import { getAccessToken } from '../auth/session';
import type { DefectTrend, TrendResult } from './types';

/** A 403 means the person's role has no reports; any other failure throws. */
export async function fetchDefectTrend(
  projectId: string,
  signal?: AbortSignal,
): Promise<TrendResult> {
  const token = await getAccessToken();
  const response = await fetch(
    `${import.meta.env.VITE_API_BASE_URL}/projects/${encodeURIComponent(projectId)}/reports/defect-trend`,
    { headers: { Authorization: `Bearer ${token}` }, signal },
  );
  if (response.status === 403) return { kind: 'restricted' };
  if (!response.ok) throw new Error(`Defect trend request failed: ${response.status}`);
  return { kind: 'ready', data: (await response.json()) as DefectTrend };
}
