import { beforeEach, describe, expect, it } from 'vitest';
import { CartService } from './cart.service';
import { InMemoryCartCatalog } from './in-memory-cart-catalog';
import { InMemoryCartRepository } from './in-memory-cart.repository';
import {
  InvalidQuantityError,
  ItemNotFoundError,
  ItemUnavailableError,
  RestaurantConflictError,
  type CatalogItem,
} from './cart.types';

const A = { restaurantId: 'a', restaurantName: 'Trattoria Verde' };
const B = { restaurantId: 'b', restaurantName: 'Sakura Ramen' };
const items: CatalogItem[] = [
  { id: 'a1', name: 'Margherita pizza', priceCents: 1250, isAvailable: true, ...A },
  { id: 'a2', name: 'Tiramisu', priceCents: 900, isAvailable: true, ...A },
  { id: 'a3', name: 'Sold out soup', priceCents: 500, isAvailable: false, ...A },
  { id: 'b1', name: 'Shoyu ramen', priceCents: 1450, isAvailable: true, ...B },
];

describe('CartService', () => {
  let repo: InMemoryCartRepository;
  let service: CartService;

  beforeEach(() => {
    repo = new InMemoryCartRepository();
    service = new CartService(repo, new InMemoryCartCatalog(items));
  });

  it('starts empty', async () => {
    expect(await service.getCart('c1')).toEqual({
      restaurant: null,
      lines: [],
      itemCount: 0,
      subtotalCents: 0,
    });
  });

  it('adds an item to an empty cart (AC 2)', async () => {
    await service.addItem('c1', 'a1');
    expect((await service.getCart('c1')).lines).toEqual([
      expect.objectContaining({ itemId: 'a1', quantity: 1 }),
    ]);
  });

  it('lists name and quantity from the catalogue and repository (AC 8)', async () => {
    await service.addItem('c1', 'a1');
    await service.setQuantity('c1', 'a1', 2);
    expect((await service.getCart('c1')).lines[0]).toEqual({
      itemId: 'a1',
      name: 'Margherita pizza',
      unitPriceCents: 1250,
      quantity: 2,
      lineTotalCents: 2500,
    });
  });

  it('raises the quantity by one when the item is added again, capped at 99', async () => {
    await service.addItem('c1', 'a1');
    await service.addItem('c1', 'a1');
    expect((await service.getCart('c1')).lines[0].quantity).toBe(2);
    await service.setQuantity('c1', 'a1', 99);
    await service.addItem('c1', 'a1');
    expect((await service.getCart('c1')).lines[0].quantity).toBe(99);
  });

  it('refuses an item from another restaurant and changes nothing (AC 1, 9)', async () => {
    await service.addItem('c1', 'a1');
    await expect(service.addItem('c1', 'b1')).rejects.toBeInstanceOf(RestaurantConflictError);
    const cart = await service.getCart('c1');
    expect(cart.restaurant).toEqual({ id: 'a', name: 'Trattoria Verde' });
    expect(cart.lines.map((l) => l.itemId)).toEqual(['a1']);
  });

  it('names both restaurants in the conflict', async () => {
    await service.addItem('c1', 'a1');
    await expect(service.addItem('c1', 'b1')).rejects.toMatchObject({
      currentRestaurant: 'Trattoria Verde',
      requestedRestaurant: 'Sakura Ramen',
    });
  });

  it('replaces the cart when replaceCart is true', async () => {
    await service.addItem('c1', 'a1');
    await service.addItem('c1', 'b1', { replaceCart: true });
    const cart = await service.getCart('c1');
    expect(cart.restaurant?.name).toBe('Sakura Ramen');
    expect(cart.lines.map((l) => l.itemId)).toEqual(['b1']);
  });

  it('shows the items subtotal (AC 4)', async () => {
    await service.addItem('c1', 'a1');
    await service.addItem('c1', 'a2');
    await service.setQuantity('c1', 'a2', 2);
    const cart = await service.getCart('c1');
    expect(cart.subtotalCents).toBe(1250 + 900 * 2);
    expect(cart.itemCount).toBe(3);
  });

  it('sets the quantity to 3 (AC 5)', async () => {
    await service.addItem('c1', 'a1');
    await service.setQuantity('c1', 'a1', 3);
    expect((await service.getCart('c1')).lines[0].quantity).toBe(3);
  });

  it('keeps the subtotal equal to price times quantity (AC 6)', async () => {
    await service.addItem('c1', 'a1');
    await service.setQuantity('c1', 'a1', 4);
    expect((await service.getCart('c1')).subtotalCents).toBe(1250 * 4);
  });

  it.each([100, -1, 1.5, Number.NaN])('rejects quantity %s and changes nothing', async (q) => {
    await service.addItem('c1', 'a1');
    await expect(service.setQuantity('c1', 'a1', q)).rejects.toBeInstanceOf(InvalidQuantityError);
    expect((await service.getCart('c1')).lines[0].quantity).toBe(1);
  });

  it('removes an item (AC 7) and leaves no restaurant', async () => {
    await service.addItem('c1', 'a1');
    await service.removeItem('c1', 'a1');
    const cart = await service.getCart('c1');
    expect(cart.lines).toEqual([]);
    expect(cart.restaurant).toBeNull();
  });

  it('removes the item when the quantity is set to 0 (AC 11)', async () => {
    await service.addItem('c1', 'a1');
    await service.setQuantity('c1', 'a1', 0);
    expect((await service.getCart('c1')).lines).toEqual([]);
  });

  it('treats removing or zeroing an absent line as a no-op', async () => {
    await service.removeItem('c1', 'a1');
    await service.setQuantity('c1', 'a1', 0);
    expect((await service.getCart('c1')).lines).toEqual([]);
  });

  it('rejects a quantity change for an item not in the cart', async () => {
    await expect(service.setQuantity('c1', 'a1', 2)).rejects.toBeInstanceOf(ItemNotFoundError);
  });

  it('rejects an unknown item and an unavailable item', async () => {
    await expect(service.addItem('c1', 'zzz')).rejects.toBeInstanceOf(ItemNotFoundError);
    await expect(service.addItem('c1', 'a3')).rejects.toBeInstanceOf(ItemUnavailableError);
    expect((await service.getCart('c1')).lines).toEqual([]);
  });

  it("keeps one customer's cart apart from another's", async () => {
    await service.addItem('c1', 'a1');
    expect((await service.getCart('c2')).lines).toEqual([]);
  });
});
