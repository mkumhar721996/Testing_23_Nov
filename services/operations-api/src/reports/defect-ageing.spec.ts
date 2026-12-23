import { describe, expect, it } from 'vitest';
import { bucketOpenDefects } from './defect-ageing';

const now = new Date('2026-12-23T12:00:00Z');
const DAY = 86_400_000;
const ages = (days: number[]) => days.map((d) => new Date(now.getTime() - d * DAY));
const counts = (days: number[]) => bucketOpenDefects(ages(days), now).map((b) => b.count);

describe('bucketOpenDefects', () => {
  it('puts defects logged 7, 8, 14, 15, 30 and 31 days ago in 1, 2, 2, 1', () => {
    expect(counts([7, 8, 14, 15, 30, 31])).toEqual([1, 2, 2, 1]);
  });

  it('returns the four buckets with labels, all zero for no defects', () => {
    expect(bucketOpenDefects([], now)).toEqual([
      { key: '0-7', label: '0–7 days', count: 0 },
      { key: '8-14', label: '8–14 days', count: 0 },
      { key: '15-30', label: '15–30 days', count: 0 },
      { key: '31+', label: '31+ days', count: 0 },
    ]);
  });

  it('counts whole days, so 7 days and 23 hours is still 0–7', () => {
    expect(counts([7 + 23 / 24])).toEqual([1, 0, 0, 0]);
  });

  it('treats a defect logged in the future as 0 days old', () => {
    expect(counts([-1])).toEqual([1, 0, 0, 0]);
  });
});
