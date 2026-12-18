export interface CartRestaurant {
  id: string;
  name: string;
  cuisine: string;
  isOpen: boolean;
  hoursLabel: string;
  deliveryFeeCents: number;
}

export interface CartItem {
  menuItemId: string;
  name: string;
  description: string;
  priceCents: number;
  addedPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface Cart {
  id: string;
  restaurant: CartRestaurant | null;
  items: CartItem[];
  removed: { menuItemId: string; name: string }[];
  note: string;
  itemCount: number;
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
}

export class DifferentRestaurantError extends Error {}
export class ItemUnavailableError extends Error {}
export class RestaurantClosedError extends Error {}

const API_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';
const CART_ID_KEY = 'cartId';

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    cache: 'no-store',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const error = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
    if (error.code === 'different_restaurant') throw new DifferentRestaurantError(error.message);
    if (error.code === 'item_unavailable') throw new ItemUnavailableError(error.message);
    if (error.code === 'restaurant_closed') throw new RestaurantClosedError(error.message);
    throw new Error(`Request failed with status ${res.status}`);
  }
  return (await res.json()) as T;
}

/** The browser keeps only the opaque cart id; the cart itself lives in the Operations API. */
export async function getOrCreateCartId(): Promise<string> {
  const stored = localStorage.getItem(CART_ID_KEY);
  if (stored) return stored;
  const { id } = await request<{ id: string }>('POST', '/carts');
  localStorage.setItem(CART_ID_KEY, id);
  return id;
}

const itemPath = (cartId: string, menuItemId: string) =>
  `/carts/${encodeURIComponent(cartId)}/items/${encodeURIComponent(menuItemId)}`;

export async function getCart(): Promise<Cart> {
  const id = await getOrCreateCartId();
  try {
    return await request<Cart>('GET', `/carts/${encodeURIComponent(id)}`);
  } catch (error) {
    // The stored cart no longer exists on the server: start a new one.
    if (error instanceof Error && error.message.endsWith('404')) {
      localStorage.removeItem(CART_ID_KEY);
      return getCart();
    }
    throw error;
  }
}

export async function addToCart(menuItemId: string, quantity: number): Promise<Cart> {
  const id = await getOrCreateCartId();
  return request<Cart>('POST', `/carts/${encodeURIComponent(id)}/items`, { menuItemId, quantity });
}

export async function setItemQuantity(menuItemId: string, quantity: number): Promise<Cart> {
  return request<Cart>('PATCH', itemPath(await getOrCreateCartId(), menuItemId), { quantity });
}

export async function removeFromCart(menuItemId: string): Promise<Cart> {
  return request<Cart>('DELETE', itemPath(await getOrCreateCartId(), menuItemId));
}

export async function saveCartNote(note: string): Promise<Cart> {
  const id = await getOrCreateCartId();
  return request<Cart>('PUT', `/carts/${encodeURIComponent(id)}/note`, { note });
}

export async function checkoutCart(): Promise<{ ready: true }> {
  const id = await getOrCreateCartId();
  return request('POST', `/carts/${encodeURIComponent(id)}/checkout`);
}
