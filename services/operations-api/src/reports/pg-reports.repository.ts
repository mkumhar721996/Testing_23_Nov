import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { PG_POOL } from '../db/database.module';
import type { ReportsRepository } from './reports.repository';
import type { ProjectRole, ProjectWithRole } from './reports.types';

@Injectable()
export class PgReportsRepository implements ReportsRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async findProjectsWithRole(personId: string): Promise<ProjectWithRole[]> {
    const { rows } = await this.pool.query<ProjectWithRole>(
      `SELECT p.id, p.name, m.role
         FROM projects p
         JOIN project_members m ON m.project_id = p.id AND m.person_id = $1
        ORDER BY p.name`,
      [personId],
    );
    return rows;
  }

  async findRole(personId: string, projectId: string): Promise<ProjectRole | null> {
    const { rows } = await this.pool.query<{ role: ProjectRole }>(
      'SELECT role FROM project_members WHERE person_id = $1 AND project_id = $2',
      [personId, projectId],
    );
    return rows[0]?.role ?? null;
  }

  async findAgeingInput(projectId: string) {
    const { rows } = await this.pool.query<{ total: number; open_created_at: Date[] | null }>(
      `SELECT count(*)::int AS total,
              array_agg(created_at) FILTER (WHERE status <> 'Closed') AS open_created_at
         FROM defects
        WHERE project_id = $1`,
      [projectId],
    );
    return { totalDefects: rows[0].total, openCreatedAt: rows[0].open_created_at ?? [] };
  }
}
