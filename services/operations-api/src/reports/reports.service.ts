import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { DefectTrendResponse } from './reports.types';
import { TREND_REPOSITORY, type TrendRepository } from './trend.repository';
import { trendWeeks } from './trend-weeks';

export const CLOCK = Symbol('CLOCK');
export type Clock = { now(): Date };

const REPORT_ROLES = ['Project admin', 'Triager/QA'];

@Injectable()
export class ReportsService {
  constructor(
    @Inject(TREND_REPOSITORY) private readonly trends: TrendRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async getDefectTrend(personId: string, projectId: string): Promise<DefectTrendResponse> {
    const role = await this.trends.findRole(personId, projectId);
    // A non-member gets 404 so the answer does not reveal that the project exists.
    if (role === null) throw new NotFoundException('Project not found');
    if (!REPORT_ROLES.includes(role)) throw new ForbiddenException('Reports are not available');
    const [weeks, total] = await Promise.all([
      this.trends.countByWeek(projectId, trendWeeks(this.clock.now())),
      this.trends.countDefects(projectId),
    ]);
    return { weeks, hasDefects: total > 0 };
  }
}
