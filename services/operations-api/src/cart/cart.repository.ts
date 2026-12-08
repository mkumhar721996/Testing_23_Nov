export const CART_REPOSITORY = Symbol('CART_REPOSITORY');

export interface StoredCart {
  restaurantId: string | null;
  lines: { itemId: string; quantity: number }[];
}

export interface CartRepository {
  load(customerId: string): Promise<StoredCart>;
  /** Replaces the whole cart in one transaction; an empty cart removes it. */
  save(customerId: string, cart: StoredCart): Promise<void>;
}
