import type { CatalogueItem, RestaurantInfo, StoredCart } from './cart.types';

export const CART_REPOSITORY = Symbol('CART_REPOSITORY');

export interface CartRepository {
  create(): Promise<string>;
  find(cartId: string): Promise<StoredCart | null>;
  findMenuItem(menuItemId: string): Promise<CatalogueItem | null>;
  findRestaurant(id: string): Promise<RestaurantInfo | null>;
  /** Inserts the row, or replaces its quantity; sets the cart's restaurant. */
  upsertItem(
    cartId: string,
    restaurantId: string,
    menuItemId: string,
    quantity: number,
    addedPriceCents: number,
  ): Promise<void>;
  setQuantity(cartId: string, menuItemId: string, quantity: number): Promise<boolean>;
  /** Clears the cart's restaurant when it empties the cart. */
  removeItems(cartId: string, menuItemIds: string[]): Promise<void>;
  setNote(cartId: string, note: string): Promise<void>;
}
