import { describe, expect, it } from 'vitest';
import { trendWeeks } from './trend-weeks';

describe('trendWeeks', () => {
  it('returns 12 Monday-start weeks, the current week last and ending at now', () => {
    const weeks = trendWeeks(new Date('2026-12-23T10:00:00Z'));
    expect(weeks).toHaveLength(12);
    expect(weeks[0].weekStart).toBe('2026-10-05');
    expect(weeks[11].weekStart).toBe('2026-12-21');
    expect(weeks[11].weekEnd.toISOString()).toBe('2026-12-23T10:00:00.000Z');
    expect(weeks[10].weekEnd.toISOString()).toBe('2026-12-21T00:00:00.000Z');
  });

  it('puts a Monday 00:00:00Z now in the week that starts then', () => {
    const weeks = trendWeeks(new Date('2026-12-21T00:00:00Z'));
    expect(weeks[11].weekStart).toBe('2026-12-21');
    expect(weeks[11].weekEnd.toISOString()).toBe('2026-12-21T00:00:00.000Z');
  });

  it('puts a Sunday 23:59Z now in the week that started the Monday before', () => {
    const weeks = trendWeeks(new Date('2026-12-27T23:59:00Z'));
    expect(weeks[11].weekStart).toBe('2026-12-21');
    expect(weeks[11].weekEnd.toISOString()).toBe('2026-12-27T23:59:00.000Z');
  });
});
