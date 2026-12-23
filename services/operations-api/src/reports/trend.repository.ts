import type { TrendWeek } from './trend-weeks';

export const TREND_REPOSITORY = Symbol('TREND_REPOSITORY');

export type TrendPoint = { weekStart: string; open: number; closed: number };

export interface TrendRepository {
  /** The person's role in the project, or null when they are not a member. */
  findRole(personId: string, projectId: string): Promise<string | null>;
  countDefects(projectId: string): Promise<number>;
  /** open/closed counts as of each weekEnd, in the order given. */
  countByWeek(projectId: string, weeks: TrendWeek[]): Promise<TrendPoint[]>;
}
