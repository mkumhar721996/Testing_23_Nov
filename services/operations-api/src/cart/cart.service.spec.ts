import { beforeEach, describe, expect, it } from 'vitest';
import { CartService } from './cart.service';
import {
  FakeCartRepository,
  GYOZA,
  NAPOLI,
  PIZZA,
  RAMEN_HOUSE,
  SHOYU,
} from './fake-cart.repository';

async function setup() {
  const repo = new FakeCartRepository();
  const service = new CartService(repo);
  const id = await repo.create();
  return { repo, service, id };
}

describe('CartService', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    ctx = await setup();
  });

  it('adds an item with its quantity (AC1)', async () => {
    const cart = await ctx.service.addItem(ctx.id, SHOYU, 2);
    expect(cart.items).toEqual([expect.objectContaining({ menuItemId: SHOYU, quantity: 2 })]);
  });

  it('refuses an item from another restaurant and leaves the cart as it was (AC2, AC8)', async () => {
    await ctx.service.addItem(ctx.id, SHOYU, 1);
    await expect(ctx.service.addItem(ctx.id, PIZZA, 1)).rejects.toMatchObject({
      response: { code: 'different_restaurant' },
    });
    const cart = await ctx.service.view(ctx.id);
    expect(cart.items.map((i) => i.menuItemId)).toEqual([SHOYU]);
    expect(cart.restaurant?.id).toBe(RAMEN_HOUSE);
  });

  it('accepts the other restaurant once the cart has been emptied (AC2)', async () => {
    await ctx.service.addItem(ctx.id, SHOYU, 1);
    await ctx.service.removeItem(ctx.id, SHOYU);
    const cart = await ctx.service.addItem(ctx.id, PIZZA, 1);
    expect(cart.restaurant?.id).toBe(NAPOLI);
  });

  it('rejects an unavailable item', async () => {
    ctx.repo.setAvailable(SHOYU, false);
    await expect(ctx.service.addItem(ctx.id, SHOYU, 1)).rejects.toMatchObject({
      response: { code: 'item_unavailable' },
    });
  });

  it('saves a trimmed note and shows it with the cart (AC3)', async () => {
    const cart = await ctx.service.setNote(ctx.id, '  No onions, ring the bell ');
    expect(cart.note).toBe('No onions, ring the bell');
    expect((await ctx.service.view(ctx.id)).note).toBe('No onions, ring the bell');
  });

  it('rejects a note over 200 characters', async () => {
    await expect(ctx.service.setNote(ctx.id, 'x'.repeat(201))).rejects.toMatchObject({
      status: 400,
    });
  });

  it('totals items plus exactly one delivery fee and nothing else (AC4, AC6)', async () => {
    await ctx.service.addItem(ctx.id, SHOYU, 2);
    const cart = await ctx.service.addItem(ctx.id, GYOZA, 1);
    expect(cart.subtotalCents).toBe(3500);
    expect(cart.deliveryFeeCents).toBe(350);
    expect(cart.totalCents).toBe(3850);
    expect(cart.itemCount).toBe(3);
    expect(Object.keys(cart)).not.toEqual(
      expect.arrayContaining(['taxCents', 'serviceFeeCents', 'tipCents', 'minimumOrderCents']),
    );
  });

  it('has no delivery fee for an empty cart', async () => {
    const cart = await ctx.service.view(ctx.id);
    expect(cart.deliveryFeeCents).toBe(0);
    expect(cart.totalCents).toBe(0);
  });

  it('lists each item with quantity, price and line total (AC5)', async () => {
    const cart = await ctx.service.addItem(ctx.id, SHOYU, 2);
    expect(cart.items[0]).toMatchObject({ quantity: 2, priceCents: 1450, lineTotalCents: 2900 });
  });

  it('shows the current price when the menu price changed (AC7)', async () => {
    await ctx.service.addItem(ctx.id, SHOYU, 1);
    ctx.repo.setPrice(SHOYU, 1550);
    const cart = await ctx.service.view(ctx.id);
    expect(cart.items[0]).toMatchObject({ priceCents: 1550, addedPriceCents: 1450 });
    expect(cart.subtotalCents).toBe(1550);
  });

  it('keeps the quantity at 99 (AC9)', async () => {
    await ctx.service.addItem(ctx.id, SHOYU, 99);
    expect((await ctx.service.setQuantity(ctx.id, SHOYU, 100)).items[0].quantity).toBe(99);
    expect((await ctx.service.addItem(ctx.id, SHOYU, 1)).items[0].quantity).toBe(99);
  });

  it('keeps the quantity at 1 (AC10)', async () => {
    await ctx.service.addItem(ctx.id, SHOYU, 1);
    expect((await ctx.service.setQuantity(ctx.id, SHOYU, 0)).items[0].quantity).toBe(1);
  });

  it('removes an unavailable item on open and says so (AC11, AC12)', async () => {
    await ctx.service.addItem(ctx.id, SHOYU, 1);
    await ctx.service.addItem(ctx.id, GYOZA, 1);
    ctx.repo.setAvailable(SHOYU, false);
    const cart = await ctx.service.view(ctx.id);
    expect(cart.items.map((i) => i.menuItemId)).toEqual([GYOZA]);
    expect(cart.removed).toEqual([{ menuItemId: SHOYU, name: 'Shoyu ramen' }]);
    const again = await ctx.service.view(ctx.id);
    expect(again.items.map((i) => i.menuItemId)).toEqual([GYOZA]);
    expect(again.removed).toEqual([]);
  });

  it('keeps items when the restaurant closes (AC13)', async () => {
    await ctx.service.addItem(ctx.id, SHOYU, 1);
    ctx.repo.setOpen(RAMEN_HOUSE, false);
    const cart = await ctx.service.view(ctx.id);
    expect(cart.items).toHaveLength(1);
    expect(cart.restaurant?.isOpen).toBe(false);
  });

  it('blocks checkout when the restaurant is closed (AC14)', async () => {
    await ctx.service.addItem(ctx.id, SHOYU, 1);
    ctx.repo.setOpen(RAMEN_HOUSE, false);
    await expect(ctx.service.checkout(ctx.id)).rejects.toMatchObject({
      response: { code: 'restaurant_closed' },
    });
  });

  it('passes checkout when the restaurant is open', async () => {
    await ctx.service.addItem(ctx.id, SHOYU, 1);
    expect(await ctx.service.checkout(ctx.id)).toEqual({ ready: true });
  });

  it('throws NotFound for an unknown cart', async () => {
    await expect(
      ctx.service.view('99999999-9999-4999-8999-999999999999'),
    ).rejects.toMatchObject({ status: 404 });
  });
});
