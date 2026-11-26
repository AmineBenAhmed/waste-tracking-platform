import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { Public } from '../../identity/access/decorators';

@ApiTags('system')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Liveness and dependency readiness' })
  async check(): Promise<{ status: string; database: string; redis: string; timestamp: string }> {
    const [database, cache] = await Promise.all([this.prisma.isHealthy(), this.redis.isHealthy()]);
    return {
      status: database && cache ? 'ok' : 'degraded',
      database: database ? 'up' : 'down',
      redis: cache ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };
  }
}
