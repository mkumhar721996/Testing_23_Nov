export type TrendPoint = { weekStart: string; open: number; closed: number };

export type DefectTrend = { weeks: TrendPoint[]; hasDefects: boolean };

export type TrendResult = { kind: 'ready'; data: DefectTrend } | { kind: 'restricted' };
