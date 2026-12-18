import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { PG_POOL } from '../db/database.module';
import type { CartRepository } from './cart.repository';
import type { CatalogueItem, RestaurantInfo, StoredCart, StoredCartRow } from './cart.types';

@Injectable()
export class PgCartRepository implements CartRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async create(): Promise<string> {
    const { rows } = await this.pool.query<{ id: string }>(`INSERT INTO cart DEFAULT VALUES RETURNING id`);
    return rows[0].id;
  }

  async find(cartId: string): Promise<StoredCart | null> {
    const cart = await this.pool.query<{ id: string; restaurantId: string | null; note: string }>(
      `SELECT id, restaurant_id AS "restaurantId", note FROM cart WHERE id = $1`,
      [cartId],
    );
    if (cart.rows.length === 0) return null;
    const items = await this.pool.query<StoredCartRow>(
      `SELECT i.menu_item_id AS "menuItemId", i.quantity, i.added_price_cents AS "addedPriceCents"
         FROM cart_item i JOIN menu_item m ON m.id = i.menu_item_id
        WHERE i.cart_id = $1
        ORDER BY m.position, m.name, m.id`,
      [cartId],
    );
    return { ...cart.rows[0], rows: items.rows };
  }

  async findMenuItem(menuItemId: string): Promise<CatalogueItem | null> {
    const { rows } = await this.pool.query<CatalogueItem>(
      `SELECT i.id, i.name, i.description, i.price_cents AS "priceCents",
              i.is_available AS "isAvailable", c.restaurant_id AS "restaurantId"
         FROM menu_item i JOIN menu_category c ON c.id = i.category_id
        WHERE i.id = $1`,
      [menuItemId],
    );
    return rows[0] ?? null;
  }

  async findRestaurant(id: string): Promise<RestaurantInfo | null> {
    const { rows } = await this.pool.query<RestaurantInfo>(
      `SELECT id, name, cuisine, is_open AS "isOpen", hours_label AS "hoursLabel",
              delivery_fee_cents AS "deliveryFeeCents"
         FROM restaurant WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async upsertItem(
    cartId: string,
    restaurantId: string,
    menuItemId: string,
    quantity: number,
    addedPriceCents: number,
  ): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`UPDATE cart SET restaurant_id = $2, updated_at = now() WHERE id = $1`, [
        cartId,
        restaurantId,
      ]);
      await client.query(
        `INSERT INTO cart_item (cart_id, menu_item_id, quantity, added_price_cents)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (cart_id, menu_item_id) DO UPDATE SET quantity = EXCLUDED.quantity`,
        [cartId, menuItemId, quantity, addedPriceCents],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async setQuantity(cartId: string, menuItemId: string, quantity: number): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      `UPDATE cart_item SET quantity = $3 WHERE cart_id = $1 AND menu_item_id = $2`,
      [cartId, menuItemId, quantity],
    );
    return (rowCount ?? 0) > 0;
  }

  async removeItems(cartId: string, menuItemIds: string[]): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`DELETE FROM cart_item WHERE cart_id = $1 AND menu_item_id = ANY($2::uuid[])`, [
        cartId,
        menuItemIds,
      ]);
      await client.query(
        `UPDATE cart SET updated_at = now(),
                restaurant_id = CASE WHEN EXISTS (SELECT 1 FROM cart_item WHERE cart_id = $1)
                                     THEN restaurant_id ELSE NULL END
          WHERE id = $1`,
        [cartId],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async setNote(cartId: string, note: string): Promise<void> {
    await this.pool.query(`UPDATE cart SET note = $2, updated_at = now() WHERE id = $1`, [cartId, note]);
  }
}
