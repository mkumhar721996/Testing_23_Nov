import { getAccessToken } from '../auth/session';
import type { CartView } from '../cart/types';

export type AddResult =
  | { status: 'added'; cart: CartView }
  | { status: 'conflict'; currentRestaurant: string; requestedRestaurant: string }
  | { status: 'unavailable' };

const API_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';

async function call(method: string, path: string, body?: unknown, signal?: AbortSignal) {
  const token = await getAccessToken();
  return fetch(`${API_URL}${path}`, {
    method,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
}

async function cartFrom(res: Response): Promise<CartView> {
  if (!res.ok) throw new Error(`Cart request failed with status ${res.status}`);
  return (await res.json()) as CartView;
}

export async function getCart(signal?: AbortSignal): Promise<CartView> {
  return cartFrom(await call('GET', '/cart', undefined, signal));
}

export async function addItem(itemId: string, opts?: { replaceCart?: boolean }): Promise<AddResult> {
  const res = await call('POST', '/cart/items', { itemId, replaceCart: opts?.replaceCart });
  if (res.status === 409) {
    const body = (await res.json()) as {
      code?: string;
      currentRestaurant?: string;
      requestedRestaurant?: string;
    };
    if (body.code === 'CART_RESTAURANT_CONFLICT') {
      return {
        status: 'conflict',
        currentRestaurant: body.currentRestaurant ?? '',
        requestedRestaurant: body.requestedRestaurant ?? '',
      };
    }
    if (body.code === 'ITEM_UNAVAILABLE') return { status: 'unavailable' };
  }
  return { status: 'added', cart: await cartFrom(res) };
}

export async function setQuantity(itemId: string, quantity: number): Promise<CartView> {
  return cartFrom(await call('PUT', `/cart/items/${encodeURIComponent(itemId)}`, { quantity }));
}

export async function removeItem(itemId: string): Promise<CartView> {
  return cartFrom(await call('DELETE', `/cart/items/${encodeURIComponent(itemId)}`));
}
