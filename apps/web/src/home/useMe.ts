import { useEffect, useState } from 'react';
import { fetchMe, type Me } from './me-api';

export type MeState = { status: 'loading' } | ({ status: 'ready' } & Me);

// A failed lookup resolves to no name: the greeting and shortcuts never depend on it.
export function useMe(): MeState {
  const [state, setState] = useState<MeState>({ status: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    fetchMe(controller.signal).then(
      (me) => setState({ status: 'ready', firstName: me.firstName, displayName: me.displayName }),
      () => {
        if (!controller.signal.aborted) {
          setState({ status: 'ready', firstName: null, displayName: null });
        }
      },
    );
    return () => controller.abort();
  }, []);
  return state;
}
