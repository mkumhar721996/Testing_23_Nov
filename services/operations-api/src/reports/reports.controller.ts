import { Controller, Get, Inject, Param, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentCustomerId } from '../auth/current-customer.decorator';
import { ReportsService } from './reports.service';
import type { DefectTrendResponse } from './reports.types';

@Controller('projects/:projectId/reports')
@UseGuards(AuthGuard)
export class ReportsController {
  constructor(@Inject(ReportsService) private readonly reports: ReportsService) {}

  // The person comes only from the verified token; the role is checked in the service.
  @Get('defect-trend')
  getDefectTrend(
    @CurrentCustomerId() personId: string,
    @Param('projectId') projectId: string,
  ): Promise<DefectTrendResponse> {
    return this.reports.getDefectTrend(personId, projectId);
  }
}
