import type { CartRepository, StoredCart } from './cart.repository';

export class InMemoryCartRepository implements CartRepository {
  private readonly carts = new Map<string, StoredCart>();
  saves = 0;

  async load(customerId: string): Promise<StoredCart> {
    const cart = this.carts.get(customerId);
    return cart
      ? { restaurantId: cart.restaurantId, lines: cart.lines.map((l) => ({ ...l })) }
      : { restaurantId: null, lines: [] };
  }

  async save(customerId: string, cart: StoredCart): Promise<void> {
    this.saves += 1;
    if (cart.lines.length === 0) {
      this.carts.delete(customerId);
      return;
    }
    this.carts.set(customerId, {
      restaurantId: cart.restaurantId,
      lines: cart.lines.map((l) => ({ ...l })),
    });
  }
}
