import { useCallback, useEffect, useState } from 'react';
import { getCart, removeItem, setQuantity } from '../api/cart';
import type { CartView } from './types';

export type CartState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; cart: CartView };

export function useCart(signedIn: boolean): {
  state: CartState;
  retry: () => void;
  changeQuantity: (itemId: string, quantity: number) => Promise<void>;
  remove: (itemId: string) => Promise<void>;
} {
  const [state, setState] = useState<CartState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // Signed out: nothing is fetched.
  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    setState({ status: 'loading' });
    getCart(controller.signal).then(
      (cart) => setState({ status: 'ready', cart }),
      () => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      },
    );
    return () => controller.abort();
  }, [signedIn, attempt]);

  const apply = useCallback(async (work: Promise<CartView>) => {
    try {
      setState({ status: 'ready', cart: await work });
    } catch {
      setState({ status: 'error' });
    }
  }, []);

  const changeQuantity = useCallback(
    (itemId: string, quantity: number) => apply(setQuantity(itemId, quantity)),
    [apply],
  );
  const remove = useCallback((itemId: string) => apply(removeItem(itemId)), [apply]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { state, retry, changeQuantity, remove };
}
