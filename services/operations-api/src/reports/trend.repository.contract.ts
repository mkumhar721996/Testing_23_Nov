import { beforeEach, describe, expect, it } from 'vitest';
import type { TrendSeedData } from './in-memory-trend.repository';
import { ReportsService } from './reports.service';
import type { TrendRepository } from './trend.repository';

export type TrendFixture = { repo: TrendRepository; seed(data: TrendSeedData): Promise<void> };

export const NOW = new Date('2026-12-23T10:00:00Z');
const WEEK = 7 * 24 * 3600 * 1000;
export const ago = (weeks: number) => new Date(NOW.getTime() - weeks * WEEK).toISOString();

const P1 = { id: 'p1', members: [{ personId: 'admin', role: 'Project admin' }] };
const P2 = { id: 'p2', members: [{ personId: 'admin', role: 'Project admin' }] };

// Shared contract: every TrendRepository implementation (in-memory and PostgreSQL) must pass it.
export function describeTrendRepository(name: string, setup: () => Promise<TrendFixture>) {
  describe(`TrendRepository contract: ${name}`, () => {
    let fixture: TrendFixture;
    let service: ReportsService;

    beforeEach(async () => {
      fixture = await setup();
      service = new ReportsService(fixture.repo, { now: () => NOW });
    });

    it('shows 0/0 before the first defect, then open, then closed', async () => {
      await fixture.seed({
        projects: [P1],
        defects: [
          {
            id: 'd1',
            projectId: 'p1',
            createdAt: ago(6),
            changes: [{ status: 'Closed', at: ago(2) }],
          },
          { id: 'd2', projectId: 'p1', createdAt: ago(1), changes: [] },
        ],
      });
      const res = await service.getDefectTrend('admin', 'p1');
      expect(res.hasDefects).toBe(true);
      expect(res.weeks).toHaveLength(12);
      expect(res.weeks.map((w) => [w.open, w.closed]).slice(0, 5)).toEqual([
        [0, 0],
        [0, 0],
        [0, 0],
        [0, 0],
        [0, 0],
      ]);
      expect(res.weeks[6]).toMatchObject({ open: 1, closed: 0 });
      expect(res.weeks[11]).toMatchObject({ weekStart: '2026-12-21', open: 1, closed: 1 });
    });

    it('counts a defect created before the window from week 1', async () => {
      await fixture.seed({
        projects: [P1],
        defects: [{ id: 'old', projectId: 'p1', createdAt: ago(40), changes: [] }],
      });
      const res = await service.getDefectTrend('admin', 'p1');
      expect(res.weeks.every((w) => w.open === 1 && w.closed === 0)).toBe(true);
    });

    it('counts a closed-then-reopened defect closed in between and open again after', async () => {
      await fixture.seed({
        projects: [P1],
        defects: [
          {
            id: 'r',
            projectId: 'p1',
            createdAt: ago(10),
            changes: [
              { status: 'Closed', at: ago(6.5) },
              { status: 'Reopened', at: ago(3.5) },
            ],
          },
        ],
      });
      const res = await service.getDefectTrend('admin', 'p1');
      const pairs = res.weeks.map((w) => [w.open, w.closed]);
      expect(pairs[3]).toEqual([1, 0]);
      expect(pairs[4]).toEqual([0, 1]);
      expect(pairs[6]).toEqual([0, 1]);
      expect(pairs[7]).toEqual([1, 0]);
      expect(pairs[11]).toEqual([1, 0]);
    });

    it('does not count a defect in a week that ended before it was created', async () => {
      await fixture.seed({
        projects: [P1],
        defects: [{ id: 'late', projectId: 'p1', createdAt: ago(0.1), changes: [] }],
      });
      const res = await service.getDefectTrend('admin', 'p1');
      expect(res.weeks.slice(0, 11).every((w) => w.open === 0 && w.closed === 0)).toBe(true);
      expect(res.weeks[11]).toMatchObject({ open: 1, closed: 0 });
    });

    it('excludes defects of another project', async () => {
      await fixture.seed({
        projects: [P1, P2],
        defects: [{ id: 'x', projectId: 'p2', createdAt: ago(3), changes: [] }],
      });
      const res = await service.getDefectTrend('admin', 'p1');
      expect(res.hasDefects).toBe(false);
      expect(res.weeks.every((w) => w.open === 0 && w.closed === 0)).toBe(true);
    });

    it('reports the role per project and null for a non-member', async () => {
      await fixture.seed({ projects: [P1], defects: [] });
      expect(await fixture.repo.findRole('admin', 'p1')).toBe('Project admin');
      expect(await fixture.repo.findRole('stranger', 'p1')).toBeNull();
    });
  });
}
