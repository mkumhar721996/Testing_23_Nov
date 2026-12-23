import type { AgeingBucket } from './reports.types';

export const AGEING_BUCKETS = [
  { key: '0-7', label: '0–7 days', min: 0, max: 7 },
  { key: '8-14', label: '8–14 days', min: 8, max: 14 },
  { key: '15-30', label: '15–30 days', min: 15, max: 30 },
  { key: '31+', label: '31+ days', min: 31, max: Infinity },
] as const;

const DAY_MS = 86_400_000;

/** Counts open defects by whole days since they were first logged (created_at). */
export function bucketOpenDefects(createdAt: Date[], now: Date): AgeingBucket[] {
  const buckets: AgeingBucket[] = AGEING_BUCKETS.map(({ key, label }) => ({
    key,
    label,
    count: 0,
  }));
  for (const created of createdAt) {
    const ageDays = Math.max(0, Math.floor((now.getTime() - created.getTime()) / DAY_MS));
    const index = AGEING_BUCKETS.findIndex((b) => ageDays >= b.min && ageDays <= b.max);
    buckets[index].count += 1;
  }
  return buckets;
}
