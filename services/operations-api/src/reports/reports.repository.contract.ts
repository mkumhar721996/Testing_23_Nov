import { ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ReportsRepository } from './reports.repository';
import { ReportsService } from './reports.service';
import type { ProjectRole } from './reports.types';

export type SeedReportDefect = { id: string; projectId: string; status: string; createdAt: Date };
export type SeedReportData = {
  projects: { id: string; name: string; members: { personId: string; role: ProjectRole }[] }[];
  defects: SeedReportDefect[];
};
export type ReportsFixture = {
  repo: ReportsRepository;
  seed(data: SeedReportData): Promise<void>;
};

export const NOW = new Date('2026-12-23T12:00:00Z');
const DAY = 86_400_000;
export const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);

export const PROJECT = (role: ProjectRole = 'Project admin') => ({
  id: 'p1',
  name: 'Payments portal',
  members: [{ personId: 'me', role }],
});
export const reportDefect = (
  id: string,
  status: string,
  createdAt: Date,
  projectId = 'p1',
): SeedReportDefect => ({ id, projectId, status, createdAt });

// Shared contract: every ReportsRepository implementation (in-memory and PostgreSQL) must pass it.
export function describeReportsRepository(name: string, setup: () => Promise<ReportsFixture>) {
  describe(`ReportsRepository contract: ${name}`, () => {
    let fixture: ReportsFixture;
    let service: ReportsService;
    const counts = async () =>
      (await service.getDefectAgeing('me', 'p1', NOW)).buckets.map((b) => b.count);

    beforeEach(async () => {
      fixture = await setup();
      service = new ReportsService(fixture.repo);
    });

    it('buckets open defects logged 7, 8, 14, 15, 30 and 31 days ago as 1, 2, 2, 1', async () => {
      await fixture.seed({
        projects: [PROJECT()],
        defects: [7, 8, 14, 15, 30, 31].map((d) => reportDefect(`d${d}`, 'Open', daysAgo(d))),
      });
      expect(await counts()).toEqual([1, 2, 2, 1]);
    });

    it('counts only the open defect when one open and one closed were logged 3 days ago', async () => {
      await fixture.seed({
        projects: [PROJECT()],
        defects: [
          reportDefect('open', 'Open', daysAgo(3)),
          reportDefect('closed', 'Closed', daysAgo(3)),
        ],
      });
      const res = await service.getDefectAgeing('me', 'p1', NOW);
      expect(res.buckets.find((b) => b.key === '0-7')?.count).toBe(1);
      expect(res.openDefects).toBe(1);
      expect(res.totalDefects).toBe(2);
    });

    it('returns zero totals for a project with no defects', async () => {
      await fixture.seed({ projects: [PROJECT()], defects: [] });
      const res = await service.getDefectAgeing('me', 'p1', NOW);
      expect(res).toMatchObject({ projectId: 'p1', totalDefects: 0, openDefects: 0 });
      expect(res.buckets.map((b) => b.count)).toEqual([0, 0, 0, 0]);
    });

    it('reports defects but none open when all are closed', async () => {
      await fixture.seed({
        projects: [PROJECT()],
        defects: [
          reportDefect('a', 'Closed', daysAgo(3)),
          reportDefect('b', 'Closed', daysAgo(40)),
        ],
      });
      const res = await service.getDefectAgeing('me', 'p1', NOW);
      expect(res).toMatchObject({ totalDefects: 2, openDefects: 0 });
    });

    it('ages a reopened defect from when it was first logged', async () => {
      await fixture.seed({
        projects: [PROJECT()],
        defects: [reportDefect('r', 'Reopened', daysAgo(20))],
      });
      const res = await service.getDefectAgeing('me', 'p1', NOW);
      expect(res.buckets.find((b) => b.key === '15-30')?.count).toBe(1);
      expect(res.buckets.find((b) => b.key === '0-7')?.count).toBe(0);
    });

    it('counts only the requested project', async () => {
      await fixture.seed({
        projects: [PROJECT(), { id: 'p2', name: 'Other', members: [] }],
        defects: [reportDefect('a', 'Open', daysAgo(1)), reportDefect('b', 'Open', daysAgo(1), 'p2')],
      });
      expect((await service.getDefectAgeing('me', 'p1', NOW)).openDefects).toBe(1);
    });

    it.each(['Project admin', 'Triager/QA'] as const)('allows a %s', async (role) => {
      await fixture.seed({ projects: [PROJECT(role)], defects: [] });
      await expect(service.getDefectAgeing('me', 'p1', NOW)).resolves.toBeDefined();
    });

    it.each(['Developer', 'Reporter'] as const)('forbids a %s', async (role) => {
      await fixture.seed({ projects: [PROJECT(role)], defects: [] });
      await expect(service.getDefectAgeing('me', 'p1', NOW)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('forbids a person who is not a member of the project', async () => {
      await fixture.seed({ projects: [PROJECT()], defects: [] });
      await expect(service.getDefectAgeing('stranger', 'p1', NOW)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.getDefectAgeing('me', 'missing', NOW)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("lists the person's projects with their role", async () => {
      await fixture.seed({
        projects: [PROJECT('Reporter'), { id: 'p0', name: 'Alpha', members: [] }],
        defects: [],
      });
      expect(await service.getProjects('me')).toEqual([
        { id: 'p1', name: 'Payments portal', role: 'Reporter' },
      ]);
    });
  });
}
