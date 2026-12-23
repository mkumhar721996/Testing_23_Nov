import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { TOKEN_VERIFIER } from '../src/auth/token-verifier';
import { PG_POOL } from '../src/db/database.module';
import { InMemoryTrendRepository } from '../src/reports/in-memory-trend.repository';
import { TREND_REPOSITORY } from '../src/reports/trend.repository';

const subjects: Record<string, string> = {
  'token-admin': 'admin',
  'token-reporter': 'reporter',
  'token-developer': 'developer',
  'token-stranger': 'stranger',
};

describe('GET /projects/:projectId/reports/defect-trend', () => {
  let app: INestApplication;
  const get = (token?: string) => {
    const req = request(app.getHttpServer()).get('/projects/p1/reports/defect-trend');
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  beforeAll(async () => {
    const repo = new InMemoryTrendRepository();
    await repo.seed({
      projects: [
        {
          id: 'p1',
          members: [
            { personId: 'admin', role: 'Project admin' },
            { personId: 'reporter', role: 'Reporter' },
            { personId: 'developer', role: 'Developer' },
          ],
        },
      ],
      defects: [],
    });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PG_POOL)
      .useValue({ end: async () => undefined })
      .overrideProvider(TREND_REPOSITORY)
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

  it('gives a Project admin 12 weekly points', async () => {
    const res = await get('token-admin').expect(200);
    expect(res.body.weeks).toHaveLength(12);
    expect(res.body.hasDefects).toBe(false);
  });

  it('refuses a Reporter and a Developer', async () => {
    await get('token-reporter').expect(403);
    await get('token-developer').expect(403);
  });

  it('does not find the project for a non-member', async () => {
    await get('token-stranger').expect(404);
  });

  it('rejects a missing or invalid token', async () => {
    await get().expect(401);
    await get('bogus').expect(401);
  });
});
