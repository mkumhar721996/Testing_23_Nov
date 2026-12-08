import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { PG_POOL } from '../db/database.module';
import type { CartRepository, StoredCart } from './cart.repository';

@Injectable()
export class PgCartRepository implements CartRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async load(customerId: string): Promise<StoredCart> {
    const { rows } = await this.pool.query<{ restaurantId: string; itemId: string; quantity: number }>(
      `SELECT c.restaurant_id AS "restaurantId", l.item_id AS "itemId", l.quantity
         FROM cart c JOIN cart_line l ON l.customer_id = c.customer_id
        WHERE c.customer_id = $1
        ORDER BY l.added_at, l.item_id`,
      [customerId],
    );
    if (rows.length === 0) return { restaurantId: null, lines: [] };
    return {
      restaurantId: rows[0].restaurantId,
      lines: rows.map((r) => ({ itemId: r.itemId, quantity: r.quantity })),
    };
  }

  async save(customerId: string, cart: StoredCart): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM cart WHERE customer_id = $1', [customerId]);
      if (cart.restaurantId !== null && cart.lines.length > 0) {
        await client.query('INSERT INTO cart (customer_id, restaurant_id) VALUES ($1, $2)', [
          customerId,
          cart.restaurantId,
        ]);
        // now() is fixed within a transaction, so offset by position to keep the added order.
        for (const [position, line] of cart.lines.entries()) {
          await client.query(
            `INSERT INTO cart_line (customer_id, item_id, quantity, added_at)
             VALUES ($1, $2, $3, now() + $4 * interval '1 millisecond')`,
            [customerId, line.itemId, line.quantity, position],
          );
        }
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
