import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { bucketOpenDefects } from './defect-ageing';
import { REPORTS_REPOSITORY, type ReportsRepository } from './reports.repository';
import type { DefectAgeingResponse, ProjectRole, ProjectWithRole } from './reports.types';

const REPORT_ROLES: ProjectRole[] = ['Project admin', 'Triager/QA'];

@Injectable()
export class ReportsService {
  constructor(@Inject(REPORTS_REPOSITORY) private readonly reports: ReportsRepository) {}

  getProjects(personId: string): Promise<ProjectWithRole[]> {
    return this.reports.findProjectsWithRole(personId);
  }

  // Role is checked here, per project, so the API refuses Reporter, Developer and non-members (ADR-0010).
  async getDefectAgeing(
    personId: string,
    projectId: string,
    now = new Date(),
  ): Promise<DefectAgeingResponse> {
    const role = await this.reports.findRole(personId, projectId);
    if (!role || !REPORT_ROLES.includes(role)) {
      throw new ForbiddenException('Reports are for Project admins and Triager/QA');
    }
    const { totalDefects, openCreatedAt } = await this.reports.findAgeingInput(projectId);
    return {
      projectId,
      totalDefects,
      openDefects: openCreatedAt.length,
      buckets: bucketOpenDefects(openCreatedAt, now),
    };
  }
}
