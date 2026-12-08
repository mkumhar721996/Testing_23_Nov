import { getAccessToken } from '../auth/session';

export type Me = { firstName: string | null; displayName: string | null };

export async function fetchMe(signal?: AbortSignal): Promise<Me> {
  const token = await getAccessToken();
  const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/me`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  if (!response.ok) throw new Error(`Me request failed: ${response.status}`);
  return (await response.json()) as Me;
}
