import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { freshTestPool, TEST_DATABASE_URL } from '../db/test-database';
import { runMigrations } from '../db/migrate';
import { PgRestaurantsRepository } from '../restaurants/pg-restaurants.repository';
import { describeCartRepository } from './cart.repository.contract';
import { PgCartCatalog } from './pg-cart-catalog';
import { PgCartRepository } from './pg-cart.repository';

// These need a PostgreSQL database: set TEST_DATABASE_URL to run them (CI provides one).
const describeWithDb = describe.skipIf(!TEST_DATABASE_URL);

const RESTAURANT = '11111111-1111-4111-8111-111111111111';
const ITEM_1 = 'b1111111-1111-4111-8111-111111111111';
const ITEM_2 = 'b1111111-1111-4111-8111-222222222222';

let pool: Pool | undefined;

async function seededPool(): Promise<Pool> {
  await pool?.end();
  pool = await freshTestPool();
  await pool.query(readFileSync(join(__dirname, '..', '..', 'seeds', 'dev-restaurants.sql'), 'utf8'));
  return pool;
}

if (TEST_DATABASE_URL) {
  describeCartRepository('PostgreSQL', async () => ({
    repo: new PgCartRepository(await seededPool()),
    restaurantId: RESTAURANT,
    itemIds: [ITEM_1, ITEM_2],
  }));
}

describeWithDb('PostgreSQL cart schema', () => {
  afterAll(async () => {
    await pool?.end();
  });

  it('runs migrations once and keeps the catalogue readable', async () => {
    const p = await seededPool();
    expect(await runMigrations(p)).toEqual([]);
    expect(await new PgRestaurantsRepository(p).list()).toHaveLength(3);
  });

  it('rejects a quantity of 0 or 100', async () => {
    const p = await seededPool();
    await p.query('INSERT INTO cart (customer_id, restaurant_id) VALUES ($1, $2)', ['c1', RESTAURANT]);
    const insert = (q: number) =>
      p.query('INSERT INTO cart_line (customer_id, item_id, quantity) VALUES ($1, $2, $3)', [
        'c1',
        ITEM_1,
        q,
      ]);
    await expect(insert(0)).rejects.toThrow(/check constraint/);
    await expect(insert(100)).rejects.toThrow(/check constraint/);
    await expect(insert(99)).resolves.toBeDefined();
  });

  it('removes a cart line when its menu item is deleted', async () => {
    const p = await seededPool();
    await new PgCartRepository(p).save('c1', {
      restaurantId: RESTAURANT,
      lines: [{ itemId: ITEM_1, quantity: 1 }],
    });
    await p.query('DELETE FROM menu_item WHERE id = $1', [ITEM_1]);
    expect((await p.query('SELECT 1 FROM cart_line')).rowCount).toBe(0);
  });

  it('reads name, price and availability through the catalogue', async () => {
    const p = await seededPool();
    const items = await new PgCartCatalog(p).findItems([ITEM_1, ITEM_2]);
    expect(items.find((i) => i.id === ITEM_1)).toMatchObject({
      name: 'Shoyu ramen',
      priceCents: 1450,
      isAvailable: true,
      restaurantId: RESTAURANT,
      restaurantName: 'Harbour Street Noodles',
    });
    expect(items.find((i) => i.id === ITEM_2)?.isAvailable).toBe(false);
  });
});
