import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../db/migrate';
import { PgRestaurantsRepository } from '../restaurants/pg-restaurants.repository';
import { PgCartRepository } from './pg-cart.repository';

const SHOYU = 'b1111111-1111-4111-8111-111111111111';
const NOODLES = '11111111-1111-4111-8111-111111111111';

// Integration test: runs only when a throwaway database is provided.
describe.skipIf(!process.env.TEST_DATABASE_URL)('PgCartRepository (database)', () => {
  let pool: Pool;
  let repo: PgCartRepository;

  beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    await runMigrations(pool);
    await pool.query(`TRUNCATE restaurant CASCADE`);
    await pool.query(readFileSync(join(__dirname, '..', '..', 'seeds', 'dev-restaurants.sql'), 'utf8'));
    repo = new PgCartRepository(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('records the cart migration once', async () => {
    expect(await runMigrations(pool)).toEqual([]);
    const { rows } = await pool.query(`SELECT name FROM schema_migrations WHERE name = '0003_cart.sql'`);
    expect(rows).toHaveLength(1);
  });

  it('rejects a quantity of 0 and of 100', async () => {
    const id = await repo.create();
    for (const quantity of [0, 100]) {
      await expect(repo.upsertItem(id, NOODLES, SHOYU, quantity, 1450)).rejects.toThrow();
    }
  });

  it('clears the restaurant when the last item is removed', async () => {
    const id = await repo.create();
    await repo.upsertItem(id, NOODLES, SHOYU, 1, 1450);
    expect((await repo.find(id))?.restaurantId).toBe(NOODLES);
    await repo.removeItems(id, [SHOYU]);
    expect(await repo.find(id)).toMatchObject({ restaurantId: null, rows: [] });
  });

  it('leaves the seeded restaurants and menus readable', async () => {
    const restaurants = new PgRestaurantsRepository(pool);
    expect(await restaurants.list()).toHaveLength(3);
    expect((await restaurants.findMenu(NOODLES))?.categories[0].items.length).toBeGreaterThan(0);
  });
});
