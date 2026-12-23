import { afterAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { freshTestPool, TEST_DATABASE_URL } from '../db/test-database';
import { PgReportsRepository } from './pg-reports.repository';
import { describeReportsRepository, type SeedReportData } from './reports.repository.contract';

// These need a PostgreSQL database: set TEST_DATABASE_URL to run them (CI provides one).
const describeWithDb = describe.skipIf(!TEST_DATABASE_URL);

let pool: Pool | undefined;

async function seed(p: Pool, data: SeedReportData) {
  const people = new Set<string>();
  for (const project of data.projects) project.members.forEach((m) => people.add(m.personId));
  for (const id of people) {
    await p.query('INSERT INTO people (id, display_name) VALUES ($1, $1)', [id]);
  }
  for (const project of data.projects) {
    await p.query('INSERT INTO projects (id, name) VALUES ($1, $2)', [project.id, project.name]);
    for (const member of project.members) {
      await p.query(
        'INSERT INTO project_members (project_id, person_id, role) VALUES ($1, $2, $3)',
        [project.id, member.personId, member.role],
      );
    }
  }
  for (const d of data.defects) {
    await p.query(
      `INSERT INTO defects (id, project_id, title, severity, status, created_at)
       VALUES ($1, $2, 't', 'Medium', $3, $4)`,
      [d.id, d.projectId, d.status, d.createdAt],
    );
  }
}

if (TEST_DATABASE_URL) {
  describeReportsRepository('PostgreSQL', async () => {
    await pool?.end();
    pool = await freshTestPool();
    const current = pool;
    return { repo: new PgReportsRepository(current), seed: (data) => seed(current, data) };
  });
}

describeWithDb('PostgreSQL project member roles', () => {
  afterAll(async () => {
    await pool?.end();
  });

  it('defaults an existing member to Developer and rejects an unknown role', async () => {
    await pool?.end();
    pool = await freshTestPool();
    await pool.query("INSERT INTO people (id, display_name) VALUES ('u', 'U')");
    await pool.query("INSERT INTO projects (id, name) VALUES ('p', 'P')");
    await pool.query("INSERT INTO project_members (project_id, person_id) VALUES ('p', 'u')");
    const { rows } = await pool.query("SELECT role FROM project_members WHERE person_id = 'u'");
    expect(rows[0].role).toBe('Developer');
    await expect(
      pool.query("UPDATE project_members SET role = 'Owner' WHERE person_id = 'u'"),
    ).rejects.toThrow(/check constraint/);
  });
});
