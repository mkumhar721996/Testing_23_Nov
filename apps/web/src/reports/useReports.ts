import { useCallback, useEffect, useState } from 'react';
import { fetchDefectAgeing, fetchReportProjects } from './reports-api';
import type { DefectAgeingResponse, ReportProject } from './types';

export type LoadState<T> =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: T };

function useLoad<T>(
  load: (signal: AbortSignal) => Promise<T>,
  key: string,
): { state: LoadState<T>; retry: () => void } {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    load(controller.signal).then(
      (data) => setState({ status: 'ready', data }),
      () => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      },
    );
    return () => controller.abort();
    // `key` identifies what is loaded; `load` is a new closure on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, retry };
}

export const useReportProjects = () => useLoad<ReportProject[]>(fetchReportProjects, 'projects');

export const useDefectAgeing = (projectId: string) =>
  useLoad<DefectAgeingResponse>((signal) => fetchDefectAgeing(projectId, signal), projectId);
