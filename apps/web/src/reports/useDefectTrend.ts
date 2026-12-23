import { useCallback, useEffect, useState } from 'react';
import { fetchDefectTrend } from './trend-api';
import type { DefectTrend } from './types';

export type DefectTrendState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'restricted' }
  | { status: 'ready'; data: DefectTrend };

export function useDefectTrend(projectId: string | null): {
  state: DefectTrendState;
  retry: () => void;
} {
  const [state, setState] = useState<DefectTrendState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (projectId === null) return;
    const controller = new AbortController();
    setState({ status: 'loading' });
    fetchDefectTrend(projectId, controller.signal).then(
      (result) =>
        setState(
          result.kind === 'restricted'
            ? { status: 'restricted' }
            : { status: 'ready', data: result.data },
        ),
      () => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      },
    );
    return () => controller.abort();
  }, [projectId, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, retry };
}
