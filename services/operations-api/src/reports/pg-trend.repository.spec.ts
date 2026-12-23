import { afterAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { freshTestPool, TEST_DATABASE_URL } from '../db/test-database';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TrendSeedData } from './in-memory-trend.repository';
import { PgTrendRepository } from './pg-trend.repository';
import { describeTrendRepository } from './trend.repository.contract';

// These need a PostgreSQL database: set TEST_DATABASE_URL to run them (CI provides one).
const describeWithDb = describe.skipIf(!TEST_DATABASE_URL);

let pool: Pool | undefined;

async function seed(p: Pool, data: TrendSeedData) {
  const people = new Set<string>();
  for (const project of data.projects) project.members.forEach((m) => people.add(m.personId));
  for (const id of people) {
    await p.query('INSERT INTO people (id, display_name) VALUES ($1, $1)', [id]);
  }
  for (const project of data.projects) {
    await p.query('INSERT INTO projects (id, name) VALUES ($1, $1)', [project.id]);
    for (const m of project.members) {
      await p.query('INSERT INTO project_members (project_id, person_id, role) VALUES ($1, $2, $3)', [
        project.id,
        m.personId,
        m.role,
      ]);
    }
  }
  for (const d of data.defects) {
    // The insert trigger writes the 'New' row at created_at; later changes are written directly
    // so the test controls their timestamps.
    await p.query(
      `INSERT INTO defects (id, project_id, title, severity, status, created_at)
       VALUES ($1, $2, 't', 'Medium', 'New', $3)`,
      [d.id, d.projectId, d.createdAt],
    );
    for (const c of d.changes) {
      await p.query(
        'INSERT INTO defect_status_changes (defect_id, to_status, changed_at) VALUES ($1, $2, $3)',
        [d.id, c.status, c.at],
      );
    }
  }
}

if (TEST_DATABASE_URL) {
  describeTrendRepository('PostgreSQL', async () => {
    await pool?.end();
    pool = await freshTestPool();
    const current = pool;
    return { repo: new PgTrendRepository(current), seed: (data) => seed(current, data) };
  });
}

describeWithDb('PostgreSQL status history migration', () => {
  afterAll(async () => {
    await pool?.end();
  });

  const countChanges = async (id: string) =>
    (await pool!.query('SELECT to_status FROM defect_status_changes WHERE defect_id = $1 ORDER BY id', [id]))
      .rows.map((r) => r.to_status);

  it('records the status on insert and on a status change only', async () => {
    await pool?.end();
    pool = await freshTestPool();
    await pool.query("INSERT INTO projects (id, name) VALUES ('p', 'P')");
    await pool.query(
      "INSERT INTO defects (id, project_id, title, severity, status) VALUES ('d', 'p', 't', 'Low', 'New')",
    );
    expect(await countChanges('d')).toEqual(['New']);
    await pool.query("UPDATE defects SET status = 'Closed' WHERE id = 'd'");
    expect(await countChanges('d')).toEqual(['New', 'Closed']);
    await pool.query("UPDATE defects SET title = 'other' WHERE id = 'd'");
    expect(await countChanges('d')).toEqual(['New', 'Closed']);
  });

  it('backfills defects and defaults existing members to Developer', async () => {
    await pool?.end();
    pool = new Pool({ connectionString: TEST_DATABASE_URL });
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    const dir = join(__dirname, '../../migrations');
    const files = readdirSync(dir).filter((f) => /^000[12]_.*\.sql$/.test(f)).sort();
    for (const f of files) await pool.query(readFileSync(join(dir, f), 'utf8'));
    await pool.query("INSERT INTO people (id, display_name) VALUES ('u', 'U')");
    await pool.query("INSERT INTO projects (id, name) VALUES ('p', 'P')");
    await pool.query("INSERT INTO project_members (project_id, person_id) VALUES ('p', 'u')");
    await pool.query(
      `INSERT INTO defects (id, project_id, title, severity, status)
       VALUES ('n', 'p', 't', 'Low', 'New'), ('c', 'p', 't', 'Low', 'Closed')`,
    );
    const migration = readdirSync(dir).find((f) => f.startsWith('0003_'))!;
    await pool.query(readFileSync(join(dir, migration), 'utf8'));
    expect(await countChanges('n')).toEqual(['New']);
    expect(await countChanges('c')).toEqual(['New', 'Closed']);
    const { rows } = await pool.query('SELECT role FROM project_members');
    expect(rows).toEqual([{ role: 'Developer' }]);
  });
});
