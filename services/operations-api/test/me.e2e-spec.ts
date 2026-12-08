import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { TOKEN_VERIFIER } from '../src/auth/token-verifier';
import { PG_POOL } from '../src/db/database.module';

const identities: Record<string, { subject: string; givenName?: string; displayName?: string }> = {
  'token-me': { subject: 'me', givenName: 'Manoj', displayName: 'Manoj Kumhar' },
  'token-nameless': { subject: 'nameless' },
};

describe('GET /me', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PG_POOL)
      .useValue({ end: async () => undefined })
      .overrideProvider(TOKEN_VERIFIER)
      .useValue({
        verify: async (token: string) => {
          if (!identities[token]) throw new Error('invalid');
          return identities[token];
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns the first and full name from the verified token', async () => {
    await request(app.getHttpServer())
      .get('/me')
      .set('Authorization', 'Bearer token-me')
      .expect(200, { firstName: 'Manoj', displayName: 'Manoj Kumhar' });
  });

  it('returns null names when the token has none', async () => {
    await request(app.getHttpServer())
      .get('/me')
      .set('Authorization', 'Bearer token-nameless')
      .expect(200, { firstName: null, displayName: null });
  });

  it('rejects a request without a token', async () => {
    await request(app.getHttpServer()).get('/me').expect(401);
  });
});
