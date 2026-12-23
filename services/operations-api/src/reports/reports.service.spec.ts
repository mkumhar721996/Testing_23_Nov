import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryTrendRepository } from './in-memory-trend.repository';
import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  let service: ReportsService;

  beforeEach(async () => {
    const repo = new InMemoryTrendRepository();
    await repo.seed({
      projects: [
        {
          id: 'p1',
          members: [
            { personId: 'admin', role: 'Project admin' },
            { personId: 'qa', role: 'Triager/QA' },
            { personId: 'dev', role: 'Developer' },
            { personId: 'rep', role: 'Reporter' },
          ],
        },
      ],
      defects: [],
    });
    service = new ReportsService(repo, { now: () => new Date('2026-12-23T10:00:00Z') });
  });

  it.each(['admin', 'qa'])('gives %s the trend', async (person) => {
    const res = await service.getDefectTrend(person, 'p1');
    expect(res.weeks).toHaveLength(12);
    expect(res.hasDefects).toBe(false);
  });

  it('refuses a Developer and a Reporter and does not know a non-member', async () => {
    await expect(service.getDefectTrend('dev', 'p1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getDefectTrend('rep', 'p1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getDefectTrend('stranger', 'p1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
