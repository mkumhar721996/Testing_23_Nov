import type { ReportsRepository } from './reports.repository';
import type { SeedReportData } from './reports.repository.contract';
import type { ProjectRole } from './reports.types';

// Second implementation of the ReportsRepository port, for service and supertest tests;
// production uses PgReportsRepository.
export class InMemoryReportsRepository implements ReportsRepository {
  private data: SeedReportData = { projects: [], defects: [] };

  async seed(data: SeedReportData): Promise<void> {
    this.data = data;
  }

  async findProjectsWithRole(personId: string) {
    return this.data.projects
      .flatMap((p) => {
        const member = p.members.find((m) => m.personId === personId);
        return member ? [{ id: p.id, name: p.name, role: member.role }] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async findRole(personId: string, projectId: string): Promise<ProjectRole | null> {
    const project = this.data.projects.find((p) => p.id === projectId);
    return project?.members.find((m) => m.personId === personId)?.role ?? null;
  }

  async findAgeingInput(projectId: string) {
    const defects = this.data.defects.filter((d) => d.projectId === projectId);
    return {
      totalDefects: defects.length,
      openCreatedAt: defects.filter((d) => d.status !== 'Closed').map((d) => d.createdAt),
    };
  }
}
