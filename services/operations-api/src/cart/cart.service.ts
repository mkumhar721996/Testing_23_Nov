import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CART_REPOSITORY, type CartRepository } from './cart.repository';
import type { CartLine, CartView } from './cart.types';

const MIN_QUANTITY = 1;
const MAX_QUANTITY = 99;
const MAX_NOTE_LENGTH = 200;

const clamp = (quantity: number) => Math.min(MAX_QUANTITY, Math.max(MIN_QUANTITY, quantity));

@Injectable()
export class CartService {
  constructor(@Inject(CART_REPOSITORY) private readonly repository: CartRepository) {}

  create(): Promise<string> {
    return this.repository.create();
  }

  /**
   * Opens the cart: reprices every row at the current menu price and drops items
   * that are unavailable or gone, reporting them in `removed`. A closed restaurant
   * keeps its items.
   */
  async view(cartId: string): Promise<CartView> {
    const cart = await this.repository.find(cartId);
    if (!cart) throw new NotFoundException('Cart not found');

    const items: CartLine[] = [];
    const removed: CartView['removed'] = [];
    for (const row of cart.rows) {
      const menuItem = await this.repository.findMenuItem(row.menuItemId);
      if (!menuItem || !menuItem.isAvailable) {
        removed.push({ menuItemId: row.menuItemId, name: menuItem?.name ?? 'An item' });
        continue;
      }
      items.push({
        menuItemId: row.menuItemId,
        name: menuItem.name,
        description: menuItem.description,
        priceCents: menuItem.priceCents,
        addedPriceCents: row.addedPriceCents,
        quantity: row.quantity,
        lineTotalCents: menuItem.priceCents * row.quantity,
      });
    }
    if (removed.length > 0) {
      await this.repository.removeItems(
        cartId,
        removed.map((r) => r.menuItemId),
      );
    }

    const restaurant =
      items.length > 0 && cart.restaurantId
        ? await this.repository.findRestaurant(cart.restaurantId)
        : null;
    const subtotalCents = items.reduce((sum, i) => sum + i.lineTotalCents, 0);
    const deliveryFeeCents = restaurant ? restaurant.deliveryFeeCents : 0;
    return {
      id: cart.id,
      restaurant,
      items,
      removed,
      note: cart.note,
      itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
      subtotalCents,
      deliveryFeeCents,
      totalCents: subtotalCents + deliveryFeeCents,
    };
  }

  async addItem(cartId: string, menuItemId: string, quantity: number): Promise<CartView> {
    const cart = await this.repository.find(cartId);
    if (!cart) throw new NotFoundException('Cart not found');
    const menuItem = await this.repository.findMenuItem(menuItemId);
    if (!menuItem) throw new NotFoundException('Menu item not found');
    if (!menuItem.isAvailable) {
      throw new UnprocessableEntityException({
        code: 'item_unavailable',
        message: `${menuItem.name} is unavailable.`,
      });
    }
    if (cart.restaurantId && cart.restaurantId !== menuItem.restaurantId) {
      throw new ConflictException({
        code: 'different_restaurant',
        message: 'A cart holds items from one restaurant only.',
      });
    }
    const existing = cart.rows.find((r) => r.menuItemId === menuItemId);
    await this.repository.upsertItem(
      cartId,
      menuItem.restaurantId,
      menuItemId,
      clamp((existing?.quantity ?? 0) + quantity),
      existing?.addedPriceCents ?? menuItem.priceCents,
    );
    return this.view(cartId);
  }

  async setQuantity(cartId: string, menuItemId: string, quantity: number): Promise<CartView> {
    await this.view(cartId);
    const found = await this.repository.setQuantity(cartId, menuItemId, clamp(quantity));
    if (!found) throw new NotFoundException('Item not in cart');
    return this.view(cartId);
  }

  async removeItem(cartId: string, menuItemId: string): Promise<CartView> {
    await this.view(cartId);
    await this.repository.removeItems(cartId, [menuItemId]);
    return this.view(cartId);
  }

  async setNote(cartId: string, note: string): Promise<CartView> {
    const trimmed = note.trim();
    if (trimmed.length > MAX_NOTE_LENGTH) {
      throw new BadRequestException(`The note can be up to ${MAX_NOTE_LENGTH} characters.`);
    }
    if (!(await this.repository.find(cartId))) throw new NotFoundException('Cart not found');
    await this.repository.setNote(cartId, trimmed);
    return this.view(cartId);
  }

  /** Only checks that the order can be placed; creating the order is another story. */
  async checkout(cartId: string): Promise<{ ready: true }> {
    const cart = await this.view(cartId);
    if (cart.restaurant && !cart.restaurant.isOpen) {
      throw new ConflictException({
        code: 'restaurant_closed',
        message: `${cart.restaurant.name} is closed, so the order can't be placed yet.`,
      });
    }
    return { ready: true };
  }
}
