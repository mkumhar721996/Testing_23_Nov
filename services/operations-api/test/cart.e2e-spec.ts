import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { TOKEN_VERIFIER } from '../src/auth/token-verifier';
import { CART_CATALOG } from '../src/cart/cart-catalog';
import { CART_REPOSITORY } from '../src/cart/cart.repository';
import { InMemoryCartCatalog } from '../src/cart/in-memory-cart-catalog';
import { InMemoryCartRepository } from '../src/cart/in-memory-cart.repository';
import { PG_POOL } from '../src/db/database.module';

const ITEM_A1 = '00000000-0000-4000-8000-0000000000a1';
const ITEM_A3 = '00000000-0000-4000-8000-0000000000a3';
const ITEM_B1 = '00000000-0000-4000-8000-0000000000b1';
const UNKNOWN = '00000000-0000-4000-8000-0000000000ff';
const A = { restaurantId: 'a', restaurantName: 'Trattoria Verde' };
const B = { restaurantId: 'b', restaurantName: 'Sakura Ramen' };

const auth = { Authorization: 'Bearer token-me' };

describe('cart', () => {
  let app: INestApplication;
  let repo: InMemoryCartRepository;

  beforeAll(async () => {
    const catalog = new InMemoryCartCatalog([
      { id: ITEM_A1, name: 'Margherita pizza', priceCents: 1250, isAvailable: true, ...A },
      { id: ITEM_A3, name: 'Sold out soup', priceCents: 500, isAvailable: false, ...A },
      { id: ITEM_B1, name: 'Shoyu ramen', priceCents: 1450, isAvailable: true, ...B },
    ]);
    repo = new InMemoryCartRepository();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PG_POOL)
      .useValue({ end: async () => undefined })
      .overrideProvider(CART_REPOSITORY)
      .useValue(repo)
      .overrideProvider(CART_CATALOG)
      .useValue(catalog)
      .overrideProvider(TOKEN_VERIFIER)
      .useValue({
        verify: async (token: string) => {
          if (token !== 'token-me') throw new Error('invalid');
          return { subject: 'me' };
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  beforeEach(async () => {
    await repo.save('me', { restaurantId: null, lines: [] });
    repo.saves = 0;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('adds an item for a signed-in customer (AC 2)', async () => {
    const res = await http().post('/cart/items').set(auth).send({ itemId: ITEM_A1 }).expect(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.lines).toEqual([expect.objectContaining({ itemId: ITEM_A1, quantity: 1 })]);
    const cart = await http().get('/cart').set(auth).expect(200);
    expect(cart.body.lines).toHaveLength(1);
    expect(cart.body.subtotalCents).toBe(1250);
  });

  it('refuses a signed-out add and stores nothing (AC 3)', async () => {
    await http().post('/cart/items').send({ itemId: ITEM_A1 }).expect(401);
    await http()
      .post('/cart/items')
      .set('Authorization', 'Bearer bogus')
      .send({ itemId: ITEM_A1 })
      .expect(401);
    expect(repo.saves).toBe(0);
    const cart = await http().get('/cart').set(auth).expect(200);
    expect(cart.body.lines).toEqual([]);
  });

  it('asks before replacing the cart and keeps it intact until confirmed (AC 9)', async () => {
    await http().post('/cart/items').set(auth).send({ itemId: ITEM_A1 }).expect(201);
    const conflict = await http().post('/cart/items').set(auth).send({ itemId: ITEM_B1 }).expect(409);
    expect(conflict.body).toMatchObject({
      code: 'CART_RESTAURANT_CONFLICT',
      currentRestaurant: 'Trattoria Verde',
      requestedRestaurant: 'Sakura Ramen',
    });
    const kept = await http().get('/cart').set(auth).expect(200);
    expect(kept.body.lines.map((l: { itemId: string }) => l.itemId)).toEqual([ITEM_A1]);

    const replaced = await http()
      .post('/cart/items')
      .set(auth)
      .send({ itemId: ITEM_B1, replaceCart: true })
      .expect(201);
    expect(replaced.body.lines.map((l: { itemId: string }) => l.itemId)).toEqual([ITEM_B1]);
  });

  it('rejects an unavailable item with ITEM_UNAVAILABLE', async () => {
    const res = await http().post('/cart/items').set(auth).send({ itemId: ITEM_A3 }).expect(409);
    expect(res.body.code).toBe('ITEM_UNAVAILABLE');
  });

  it('answers 404 for an unknown item and 400 for a malformed body', async () => {
    await http().post('/cart/items').set(auth).send({ itemId: UNKNOWN }).expect(404);
    await http().post('/cart/items').set(auth).send({ itemId: 'nope' }).expect(400);
    await http().post('/cart/items').set(auth).send({}).expect(400);
    await http()
      .post('/cart/items')
      .set(auth)
      .send({ itemId: ITEM_A1, replaceCart: 'yes' })
      .expect(400);
  });

  it('sets a quantity and the subtotal follows (AC 5, 6)', async () => {
    await http().post('/cart/items').set(auth).send({ itemId: ITEM_A1 }).expect(201);
    const res = await http().put(`/cart/items/${ITEM_A1}`).set(auth).send({ quantity: 3 }).expect(200);
    expect(res.body.lines[0].quantity).toBe(3);
    expect(res.body.subtotalCents).toBe(3750);
  });

  it('rejects an out-of-range quantity and a non-UUID id with 400', async () => {
    await http().post('/cart/items').set(auth).send({ itemId: ITEM_A1 }).expect(201);
    await http().put(`/cart/items/${ITEM_A1}`).set(auth).send({ quantity: 100 }).expect(400);
    await http().put(`/cart/items/${ITEM_A1}`).set(auth).send({ quantity: 'x' }).expect(400);
    await http().put('/cart/items/not-a-uuid').set(auth).send({ quantity: 2 }).expect(400);
  });

  it('removes an item with quantity 0 or DELETE (AC 7, 11)', async () => {
    await http().post('/cart/items').set(auth).send({ itemId: ITEM_A1 }).expect(201);
    const zero = await http().put(`/cart/items/${ITEM_A1}`).set(auth).send({ quantity: 0 }).expect(200);
    expect(zero.body.lines).toEqual([]);
    await http().post('/cart/items').set(auth).send({ itemId: ITEM_A1 }).expect(201);
    const del = await http().delete(`/cart/items/${ITEM_A1}`).set(auth).expect(200);
    expect(del.body.lines).toEqual([]);
    expect(del.body.restaurant).toBeNull();
  });

  it('requires a token on every route', async () => {
    await http().get('/cart').expect(401);
    await http().put(`/cart/items/${ITEM_A1}`).send({ quantity: 1 }).expect(401);
    await http().delete(`/cart/items/${ITEM_A1}`).expect(401);
  });
});
