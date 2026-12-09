import { Inject, Injectable } from '@nestjs/common';
import { CART_CATALOG, type CartCatalog } from './cart-catalog';
import { CART_REPOSITORY, type CartRepository, type StoredCart } from './cart.repository';
import {
  InvalidQuantityError,
  ItemNotFoundError,
  ItemUnavailableError,
  RestaurantConflictError,
  type CartView,
} from './cart.types';

const MAX_QUANTITY = 99;

@Injectable()
export class CartService {
  constructor(
    @Inject(CART_REPOSITORY) private readonly carts: CartRepository,
    @Inject(CART_CATALOG) private readonly catalog: CartCatalog,
  ) {}

  async getCart(customerId: string): Promise<CartView> {
    return this.view(await this.carts.load(customerId));
  }

  async addItem(
    customerId: string,
    itemId: string,
    opts: { replaceCart?: boolean } = {},
  ): Promise<CartView> {
    const [item] = await this.catalog.findItems([itemId]);
    if (!item) throw new ItemNotFoundError();
    if (!item.isAvailable) throw new ItemUnavailableError();

    let cart = await this.carts.load(customerId);
    if (cart.restaurantId !== null && cart.restaurantId !== item.restaurantId) {
      if (!opts.replaceCart) {
        const [current] = await this.catalog.findItems(cart.lines.map((l) => l.itemId));
        throw new RestaurantConflictError(current?.restaurantName ?? '', item.restaurantName);
      }
      cart = { restaurantId: null, lines: [] };
    }

    const existing = cart.lines.find((l) => l.itemId === itemId);
    const lines = existing
      ? cart.lines.map((l) =>
          l.itemId === itemId ? { ...l, quantity: Math.min(l.quantity + 1, MAX_QUANTITY) } : l,
        )
      : [...cart.lines, { itemId, quantity: 1 }];
    return this.persist(customerId, { restaurantId: item.restaurantId, lines });
  }

  async setQuantity(customerId: string, itemId: string, quantity: number): Promise<CartView> {
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
      throw new InvalidQuantityError();
    }
    if (quantity === 0) return this.removeItem(customerId, itemId);
    const cart = await this.carts.load(customerId);
    if (!cart.lines.some((l) => l.itemId === itemId)) throw new ItemNotFoundError();
    const lines = cart.lines.map((l) => (l.itemId === itemId ? { ...l, quantity } : l));
    return this.persist(customerId, { ...cart, lines });
  }

  async removeItem(customerId: string, itemId: string): Promise<CartView> {
    const cart = await this.carts.load(customerId);
    if (!cart.lines.some((l) => l.itemId === itemId)) return this.view(cart);
    const lines = cart.lines.filter((l) => l.itemId !== itemId);
    return this.persist(customerId, { restaurantId: lines.length ? cart.restaurantId : null, lines });
  }

  private async persist(customerId: string, cart: StoredCart): Promise<CartView> {
    await this.carts.save(customerId, cart);
    return this.view(cart);
  }

  // Names and prices are read from the catalogue at view time, never taken from the client.
  private async view(cart: StoredCart): Promise<CartView> {
    const empty: CartView = { restaurant: null, lines: [], itemCount: 0, subtotalCents: 0 };
    if (cart.lines.length === 0) return empty;
    const found = await this.catalog.findItems(cart.lines.map((l) => l.itemId));
    const byId = new Map(found.map((i) => [i.id, i]));
    const lines = cart.lines.flatMap((l) => {
      const item = byId.get(l.itemId);
      if (!item) return [];
      return [
        {
          itemId: l.itemId,
          name: item.name,
          unitPriceCents: item.priceCents,
          quantity: l.quantity,
          lineTotalCents: item.priceCents * l.quantity,
        },
      ];
    });
    if (lines.length === 0) return empty;
    const first = byId.get(lines[0].itemId)!;
    return {
      restaurant: { id: first.restaurantId, name: first.restaurantName },
      lines,
      itemCount: lines.reduce((n, l) => n + l.quantity, 0),
      subtotalCents: lines.reduce((n, l) => n + l.lineTotalCents, 0),
    };
  }
}
