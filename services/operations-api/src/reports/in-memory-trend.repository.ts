import type { TrendPoint, TrendRepository } from './trend.repository';
import type { TrendWeek } from './trend-weeks';

export type TrendSeedProject = { id: string; members: { personId: string; role: string }[] };
/** A defect starts 'New' at createdAt; `changes` are its later status changes, oldest first. */
export type TrendSeedDefect = {
  id: string;
  projectId: string;
  createdAt: string; // ISO 8601
  changes: { status: string; at: string }[];
};
export type TrendSeedData = { projects: TrendSeedProject[]; defects: TrendSeedDefect[] };

// Second implementation of the TrendRepository port, for service and supertest tests;
// production uses PgTrendRepository.
export class InMemoryTrendRepository implements TrendRepository {
  private data: TrendSeedData = { projects: [], defects: [] };

  async seed(data: TrendSeedData): Promise<void> {
    this.data = data;
  }

  async findRole(personId: string, projectId: string) {
    const project = this.data.projects.find((p) => p.id === projectId);
    return project?.members.find((m) => m.personId === personId)?.role ?? null;
  }

  async countDefects(projectId: string) {
    return this.data.defects.filter((d) => d.projectId === projectId).length;
  }

  async countByWeek(projectId: string, weeks: TrendWeek[]): Promise<TrendPoint[]> {
    const defects = this.data.defects.filter((d) => d.projectId === projectId);
    return weeks.map(({ weekStart, weekEnd }) => {
      const point = { weekStart, open: 0, closed: 0 };
      for (const d of defects) {
        if (new Date(d.createdAt) > weekEnd) continue;
        let status = 'New';
        for (const c of d.changes) if (new Date(c.at) <= weekEnd) status = c.status;
        if (status === 'Closed') point.closed += 1;
        else point.open += 1;
      }
      return point;
    });
  }
}
