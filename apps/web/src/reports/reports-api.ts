import { getAccessToken } from '../auth/session';
import type { DefectAgeingResponse, ReportProject } from './types';

async function getReport<T>(path: string, signal?: AbortSignal): Promise<T> {
  const token = await getAccessToken();
  const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  if (!response.ok) throw new Error(`Reports request failed: ${response.status}`);
  return (await response.json()) as T;
}

export const fetchReportProjects = (signal?: AbortSignal) =>
  getReport<ReportProject[]>('/reports/projects', signal);

export const fetchDefectAgeing = (projectId: string, signal?: AbortSignal) =>
  getReport<DefectAgeingResponse>(
    `/reports/defect-ageing?projectId=${encodeURIComponent(projectId)}`,
    signal,
  );
