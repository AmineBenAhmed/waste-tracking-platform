import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

describe('HealthController', () => {
  it('reports degraded status when a dependency is down', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: PrismaService, useValue: { isHealthy: async () => false } },
        { provide: RedisService, useValue: { isHealthy: async () => true } },
      ],
    }).compile();

    const result = await moduleRef.get(HealthController).check();
    expect(result).toMatchObject({ status: 'degraded', database: 'down', redis: 'up' });
  });
});
