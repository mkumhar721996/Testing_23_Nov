import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { TOKEN_VERIFIER } from '../src/auth/token-verifier';
import { PG_POOL } from '../src/db/database.module';
import { InMemoryReportsRepository } from '../src/reports/in-memory-reports.repository';
import { REPORTS_REPOSITORY } from '../src/reports/reports.repository';

const subjects: Record<string, string> = {
  'token-admin': 'admin',
  'token-triager': 'triager',
  'token-developer': 'developer',
  'token-reporter': 'reporter',
  'token-stranger': 'stranger',
};
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000 - 60_000);

describe('reports API', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const repo = new InMemoryReportsRepository();
    await repo.seed({
      projects: [
        {
          id: 'p1',
          name: 'Payments portal',
          members: [
            { personId: 'admin', role: 'Project admin' },
            { personId: 'triager', role: 'Triager/QA' },
            { personId: 'developer', role: 'Developer' },
            { personId: 'reporter', role: 'Reporter' },
          ],
        },
      ],
      defects: [
        { id: 'a', projectId: 'p1', status: 'Open', createdAt: daysAgo(2) },
        { id: 'b', projectId: 'p1', status: 'Closed', createdAt: daysAgo(40) },
      ],
    });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PG_POOL)
      .useValue({ end: async () => undefined })
      .overrideProvider(REPORTS_REPOSITORY)
      .useValue(repo)
      .overrideProvider(TOKEN_VERIFIER)
      .useValue({
        verify: async (token: string) => {
          if (!subjects[token]) throw new Error('invalid');
          return { subject: subjects[token] };
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const ageing = (token: string, query = '?projectId=p1') =>
    request(app.getHttpServer())
      .get(`/reports/defect-ageing${query}`)
      .set('Authorization', `Bearer ${token}`);

  it.each(['token-admin', 'token-triager'])('returns the ageing buckets to %s', async (token) => {
    const res = await ageing(token).expect(200);
    expect(res.body.buckets).toHaveLength(4);
    expect(res.body).toMatchObject({ projectId: 'p1', totalDefects: 2, openDefects: 1 });
    expect(res.body.buckets[0]).toEqual({ key: '0-7', label: '0–7 days', count: 1 });
  });

  it.each(['token-developer', 'token-reporter', 'token-stranger'])(
    'returns 403 to %s',
    async (token) => {
      await ageing(token).expect(403);
    },
  );

  it('returns 400 without a projectId and 401 without a valid token', async () => {
    await ageing('token-admin', '').expect(400);
    await request(app.getHttpServer()).get('/reports/defect-ageing?projectId=p1').expect(401);
    await ageing('bogus').expect(401);
  });

  it("lists the signed-in person's projects with their role", async () => {
    const res = await request(app.getHttpServer())
      .get('/reports/projects')
      .set('Authorization', 'Bearer token-developer')
      .expect(200);
    expect(res.body).toEqual([{ id: 'p1', name: 'Payments portal', role: 'Developer' }]);
  });
});
