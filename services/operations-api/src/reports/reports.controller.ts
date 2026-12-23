import { BadRequestException, Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentCustomerId } from '../auth/current-customer.decorator';
import { ReportsService } from './reports.service';
import type { DefectAgeingResponse, ProjectWithRole } from './reports.types';

@Controller('reports')
@UseGuards(AuthGuard)
export class ReportsController {
  constructor(@Inject(ReportsService) private readonly reports: ReportsService) {}

  // The person comes only from the verified token, never from path, query or body.
  @Get('projects')
  getProjects(@CurrentCustomerId() personId: string): Promise<ProjectWithRole[]> {
    return this.reports.getProjects(personId);
  }

  @Get('defect-ageing')
  getDefectAgeing(
    @CurrentCustomerId() personId: string,
    @Query('projectId') projectId?: string,
  ): Promise<DefectAgeingResponse> {
    if (!projectId) throw new BadRequestException('projectId is required');
    return this.reports.getDefectAgeing(personId, projectId);
  }
}
