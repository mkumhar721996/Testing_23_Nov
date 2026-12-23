export type TrendWeek = { weekStart: string; weekEnd: Date };

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const WEEK_COUNT = 12;

/** The 12 Monday-start (UTC) weeks ending with the current one, oldest first; the current week ends at now. */
export function trendWeeks(now: Date): TrendWeek[] {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  const currentStart = today - daysSinceMonday * DAY_MS;
  return Array.from({ length: WEEK_COUNT }, (_, i) => {
    const start = currentStart - (WEEK_COUNT - 1 - i) * WEEK_MS;
    return {
      weekStart: new Date(start).toISOString().slice(0, 10),
      weekEnd: new Date(Math.min(now.getTime(), start + WEEK_MS)),
    };
  });
}
