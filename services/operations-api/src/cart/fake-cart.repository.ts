import { randomUUID } from 'node:crypto';
import type { CartRepository } from './cart.repository';
import type { CatalogueItem, RestaurantInfo, StoredCart } from './cart.types';

export const RAMEN_HOUSE = '11111111-1111-4111-8111-111111111111';
export const NAPOLI = '22222222-2222-4222-8222-222222222222';
export const SHOYU = 'b1111111-1111-4111-8111-111111111111';
export const GYOZA = 'b1111111-1111-4111-8111-222222222222';
export const PIZZA = 'b2222222-2222-4222-8222-111111111111';

/** In-memory repository for tests, so they run without a database. */
export class FakeCartRepository implements CartRepository {
  carts = new Map<string, StoredCart>();
  restaurants = new Map<string, RestaurantInfo>([
    [
      RAMEN_HOUSE,
      {
        id: RAMEN_HOUSE,
        name: 'Ramen House',
        cuisine: 'Japanese',
        isOpen: true,
        hoursLabel: 'Open 10:00 to 22:00',
        deliveryFeeCents: 350,
      },
    ],
    [
      NAPOLI,
      {
        id: NAPOLI,
        name: 'Napoli Corner',
        cuisine: 'Italian',
        isOpen: true,
        hoursLabel: 'Open 11:00 to 23:00',
        deliveryFeeCents: 400,
      },
    ],
  ]);
  items = new Map<string, CatalogueItem>([
    [SHOYU, item(SHOYU, 'Shoyu ramen', 1450, RAMEN_HOUSE)],
    [GYOZA, item(GYOZA, 'Pork gyoza', 600, RAMEN_HOUSE)],
    [PIZZA, item(PIZZA, 'Margherita pizza', 1200, NAPOLI)],
  ]);

  async create(): Promise<string> {
    const id = randomUUID();
    this.carts.set(id, { id, restaurantId: null, note: '', rows: [] });
    return id;
  }

  async find(cartId: string): Promise<StoredCart | null> {
    const cart = this.carts.get(cartId);
    return cart ? structuredClone(cart) : null;
  }

  async findMenuItem(menuItemId: string): Promise<CatalogueItem | null> {
    return this.items.get(menuItemId) ?? null;
  }

  async findRestaurant(id: string): Promise<RestaurantInfo | null> {
    return this.restaurants.get(id) ?? null;
  }

  async upsertItem(
    cartId: string,
    restaurantId: string,
    menuItemId: string,
    quantity: number,
    addedPriceCents: number,
  ): Promise<void> {
    const cart = this.carts.get(cartId)!;
    cart.restaurantId = restaurantId;
    const row = cart.rows.find((r) => r.menuItemId === menuItemId);
    if (row) row.quantity = quantity;
    else cart.rows.push({ menuItemId, quantity, addedPriceCents });
  }

  async setQuantity(cartId: string, menuItemId: string, quantity: number): Promise<boolean> {
    const row = this.carts.get(cartId)?.rows.find((r) => r.menuItemId === menuItemId);
    if (!row) return false;
    row.quantity = quantity;
    return true;
  }

  async removeItems(cartId: string, menuItemIds: string[]): Promise<void> {
    const cart = this.carts.get(cartId)!;
    cart.rows = cart.rows.filter((r) => !menuItemIds.includes(r.menuItemId));
    if (cart.rows.length === 0) cart.restaurantId = null;
  }

  async setNote(cartId: string, note: string): Promise<void> {
    this.carts.get(cartId)!.note = note;
  }

  setPrice(menuItemId: string, priceCents: number): void {
    this.items.get(menuItemId)!.priceCents = priceCents;
  }

  setAvailable(menuItemId: string, isAvailable: boolean): void {
    this.items.get(menuItemId)!.isAvailable = isAvailable;
  }

  setOpen(restaurantId: string, isOpen: boolean): void {
    this.restaurants.get(restaurantId)!.isOpen = isOpen;
  }
}

function item(id: string, name: string, priceCents: number, restaurantId: string): CatalogueItem {
  return { id, name, description: '', priceCents, isAvailable: true, restaurantId };
}
