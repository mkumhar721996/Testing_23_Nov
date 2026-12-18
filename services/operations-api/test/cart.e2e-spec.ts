import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { CART_REPOSITORY } from '../src/cart/cart.repository';
import { FakeCartRepository, PIZZA, RAMEN_HOUSE, SHOYU } from '../src/cart/fake-cart.repository';

describe('carts (public, no Authorization header)', () => {
  let app: INestApplication;
  const repo = new FakeCartRepository();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CART_REPOSITORY)
      .useValue(repo)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const newCart = async () => (await http().post('/carts').expect(201)).body.id as string;

  it('creates a cart, adds, changes, notes and removes an item', async () => {
    const id = await newCart();
    const added = await http().post(`/carts/${id}/items`).send({ menuItemId: SHOYU, quantity: 2 }).expect(200);
    expect(added.body.items[0]).toMatchObject({
      quantity: 2,
      priceCents: 1450,
      lineTotalCents: 2900,
    });
    const patched = await http().patch(`/carts/${id}/items/${SHOYU}`).send({ quantity: 5 }).expect(200);
    expect(patched.body.items[0].quantity).toBe(5);
    const noted = await http().put(`/carts/${id}/note`).send({ note: 'No onions' }).expect(200);
    expect(noted.body.note).toBe('No onions');
    const got = await http().get(`/carts/${id}`).expect(200);
    expect(got.body.totalCents).toBe(5 * 1450 + 350);
    const removed = await http().delete(`/carts/${id}/items/${SHOYU}`).expect(200);
    expect(removed.body.items).toEqual([]);
  });

  it('refuses a second restaurant with 409 (AC8)', async () => {
    const id = await newCart();
    await http().post(`/carts/${id}/items`).send({ menuItemId: SHOYU, quantity: 1 }).expect(200);
    const res = await http().post(`/carts/${id}/items`).send({ menuItemId: PIZZA, quantity: 1 }).expect(409);
    expect(res.body.code).toBe('different_restaurant');
  });

  it('rejects a note over 200 characters and a bad quantity with 400', async () => {
    const id = await newCart();
    await http().put(`/carts/${id}/note`).send({ note: 'x'.repeat(201) }).expect(400);
    await http().post(`/carts/${id}/items`).send({ menuItemId: SHOYU, quantity: 'two' }).expect(400);
  });

  it('blocks checkout with 409 when the restaurant is closed (AC14)', async () => {
    const id = await newCart();
    await http().post(`/carts/${id}/items`).send({ menuItemId: SHOYU, quantity: 1 }).expect(200);
    await http().post(`/carts/${id}/checkout`).expect(200, { ready: true });
    repo.setOpen(RAMEN_HOUSE, false);
    const res = await http().post(`/carts/${id}/checkout`).expect(409);
    expect(res.body.code).toBe('restaurant_closed');
    repo.setOpen(RAMEN_HOUSE, true);
  });

  it('rejects a malformed id, 404s an unknown cart, and is not cacheable', async () => {
    await http().get('/carts/not-a-uuid').expect(400);
    await http().get('/carts/99999999-9999-4999-8999-999999999999').expect(404);
    const id = await newCart();
    await http().get(`/carts/${id}`).expect('Cache-Control', 'no-store');
  });
});
