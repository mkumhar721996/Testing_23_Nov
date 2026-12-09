import type { CatalogItem } from './cart.types';

export const CART_CATALOG = Symbol('CART_CATALOG');

export interface CartCatalog {
  /** Items that exist, in any order; unknown ids are simply absent. */
  findItems(itemIds: string[]): Promise<CatalogItem[]>;
}
