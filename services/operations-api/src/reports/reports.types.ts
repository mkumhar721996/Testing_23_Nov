import type { TrendPoint } from './trend.repository';

export type DefectTrendResponse = { weeks: TrendPoint[]; hasDefects: boolean };
