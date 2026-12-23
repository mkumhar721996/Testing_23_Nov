import type { ProjectRole, ProjectWithRole } from './reports.types';

export const REPORTS_REPOSITORY = Symbol('REPORTS_REPOSITORY');

export interface ReportsRepository {
  /** The projects the person is a member of, with their role in each; by project name. */
  findProjectsWithRole(personId: string): Promise<ProjectWithRole[]>;
  /** The person's role in the project, or null when they are not a member. */
  findRole(personId: string, projectId: string): Promise<ProjectRole | null>;
  /** All defects of the project: how many, and created_at of those not Closed. */
  findAgeingInput(projectId: string): Promise<{ totalDefects: number; openCreatedAt: Date[] }>;
}
