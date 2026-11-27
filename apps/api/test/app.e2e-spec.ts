import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HealthController } from '../src/common/health/health.controller';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { RlsPreflightService } from '../src/common/prisma/rls-preflight.service';
import { RedisService } from '../src/common/redis/redis.service';

describe('system health (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: PrismaService, useValue: { isHealthy: async () => true } },
        { provide: RedisService, useValue: { isHealthy: async () => true } },
        { provide: RlsPreflightService, useValue: { status: () => 'ok' } },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns ok', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(response.body).toMatchObject({ status: 'ok', database: 'up', redis: 'up', rls: 'ok' });
  });
});
