import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAccessTokenSource } from '../auth/session';
import { addItem, getCart, removeItem, setQuantity } from './cart';

const cart = { restaurant: null, lines: [], itemCount: 0, subtotalCents: 0 };
const reply = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setAccessTokenSource(async () => 'my-token');
});
afterEach(() => {
  vi.unstubAllGlobals();
  setAccessTokenSource(async () => '');
});

describe('cart api', () => {
  it('sends the bearer token and never caches', async () => {
    fetchMock.mockReturnValue(reply(200, cart));
    expect(await getCart()).toEqual(cart);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/cart$/);
    expect(init.cache).toBe('no-store');
    expect(init.headers.Authorization).toBe('Bearer my-token');
  });

  it('posts the item and returns the cart', async () => {
    fetchMock.mockReturnValue(reply(201, cart));
    expect(await addItem('i1', { replaceCart: true })).toEqual({ status: 'added', cart });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/cart\/items$/);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ itemId: 'i1', replaceCart: true });
  });

  it('maps a restaurant conflict to a typed result', async () => {
    fetchMock.mockReturnValue(
      reply(409, { code: 'CART_RESTAURANT_CONFLICT', currentRestaurant: 'A', requestedRestaurant: 'B' }),
    );
    expect(await addItem('i1')).toEqual({
      status: 'conflict',
      currentRestaurant: 'A',
      requestedRestaurant: 'B',
    });
  });

  it('maps an unavailable item to a typed result', async () => {
    fetchMock.mockReturnValue(reply(409, { code: 'ITEM_UNAVAILABLE' }));
    expect(await addItem('i1')).toEqual({ status: 'unavailable' });
  });

  it('throws on any other failure', async () => {
    fetchMock.mockReturnValue(reply(401, {}));
    await expect(addItem('i1')).rejects.toThrow();
    fetchMock.mockReturnValue(reply(500, {}));
    await expect(getCart()).rejects.toThrow();
  });

  it('puts a quantity and deletes an item', async () => {
    fetchMock.mockReturnValue(reply(200, cart));
    await setQuantity('i1', 3);
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ quantity: 3 });
    fetchMock.mockReturnValue(reply(200, cart));
    await removeItem('i1');
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE');
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/cart\/items\/i1$/);
  });
});
