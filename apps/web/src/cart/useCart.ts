import { useCallback, useEffect, useState } from 'react';
import {
  RestaurantClosedError,
  addToCart,
  checkoutCart,
  getCart,
  removeFromCart,
  saveCartNote,
  setItemQuantity,
  type Cart,
} from '../api/cart';

export type CartState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; cart: Cart; removed: Cart['removed'] };

/** Loads the cart (the API reprices it and drops unavailable items) and re-renders from each response. */
export function useCart() {
  const [state, setState] = useState<CartState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setState({ status: 'loading' });
    getCart()
      .then((cart) => current && setState({ status: 'ready', cart, removed: cart.removed }))
      .catch(() => current && setState({ status: 'error' }));
    return () => {
      current = false;
    };
  }, [attempt]);

  const apply = useCallback(async (change: Promise<Cart>) => {
    const cart = await change;
    // A removal notice is shown only with the response that carried it.
    setState((prev) => ({
      status: 'ready',
      cart,
      removed: [...(prev.status === 'ready' ? prev.removed : []), ...cart.removed],
    }));
    return cart;
  }, []);

  return {
    state,
    retry: useCallback(() => setAttempt((n) => n + 1), []),
    add: useCallback((menuItemId: string, quantity: number) => apply(addToCart(menuItemId, quantity)), [apply]),
    setQuantity: useCallback(
      (menuItemId: string, quantity: number) => apply(setItemQuantity(menuItemId, quantity)),
      [apply],
    ),
    remove: useCallback((menuItemId: string) => apply(removeFromCart(menuItemId)), [apply]),
    saveNote: useCallback((note: string) => apply(saveCartNote(note)), [apply]),
    /** Resolves true when the order can be placed; false when the restaurant is closed (cart re-read). */
    placeOrder: useCallback(async () => {
      try {
        await checkoutCart();
        return true;
      } catch (error) {
        if (!(error instanceof RestaurantClosedError)) throw error;
        await apply(getCart());
        return false;
      }
    }, [apply]),
  };
}
