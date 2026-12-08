import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { PG_POOL } from '../db/database.module';
import type { CartCatalog } from './cart-catalog';
import type { CatalogItem } from './cart.types';

@Injectable()
export class PgCartCatalog implements CartCatalog {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async findItems(itemIds: string[]): Promise<CatalogItem[]> {
    if (itemIds.length === 0) return [];
    const { rows } = await this.pool.query<CatalogItem>(
      `SELECT i.id, i.name, i.price_cents AS "priceCents", i.is_available AS "isAvailable",
              r.id AS "restaurantId", r.name AS "restaurantName"
         FROM menu_item i
         JOIN menu_category c ON c.id = i.category_id
         JOIN restaurant r ON r.id = c.restaurant_id
        WHERE i.id = ANY($1::uuid[])`,
      [itemIds],
    );
    return rows;
  }
}
