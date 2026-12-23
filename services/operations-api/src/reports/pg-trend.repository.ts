import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { PG_POOL } from '../db/database.module';
import type { TrendPoint, TrendRepository } from './trend.repository';
import type { TrendWeek } from './trend-weeks';

// Each week's status of a defect is its latest status change at or before the week's end.
const COUNT_BY_WEEK = `
  SELECT w.ord,
         count(*) FILTER (WHERE s.to_status IS NOT NULL AND s.to_status <> 'Closed')::int AS open,
         count(*) FILTER (WHERE s.to_status = 'Closed')::int AS closed
    FROM unnest($2::timestamptz[]) WITH ORDINALITY AS w(week_end, ord)
    LEFT JOIN defects d ON d.project_id = $1 AND d.created_at <= w.week_end
    LEFT JOIN LATERAL (SELECT c.to_status FROM defect_status_changes c
                        WHERE c.defect_id = d.id AND c.changed_at <= w.week_end
                        ORDER BY c.changed_at DESC, c.id DESC LIMIT 1) s ON true
   GROUP BY w.ord ORDER BY w.ord`;

@Injectable()
export class PgTrendRepository implements TrendRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async findRole(personId: string, projectId: string): Promise<string | null> {
    const { rows } = await this.pool.query<{ role: string }>(
      'SELECT role FROM project_members WHERE project_id = $1 AND person_id = $2',
      [projectId, personId],
    );
    return rows[0]?.role ?? null;
  }

  async countDefects(projectId: string): Promise<number> {
    const { rows } = await this.pool.query<{ total: number }>(
      'SELECT count(*)::int AS total FROM defects WHERE project_id = $1',
      [projectId],
    );
    return rows[0].total;
  }

  async countByWeek(projectId: string, weeks: TrendWeek[]): Promise<TrendPoint[]> {
    const { rows } = await this.pool.query<{ open: number; closed: number }>(COUNT_BY_WEEK, [
      projectId,
      weeks.map((w) => w.weekEnd),
    ]);
    return weeks.map((w, i) => ({ weekStart: w.weekStart, open: rows[i].open, closed: rows[i].closed }));
  }
}
