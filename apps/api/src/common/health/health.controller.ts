import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { RlsPreflightService } from '../prisma/rls-preflight.service';
import { RedisService } from '../redis/redis.service';
import { Public } from '../../identity/access/decorators';

@ApiTags('system')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly rls: RlsPreflightService,
  ) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Liveness and dependency readiness' })
  async check(): Promise<{ status: string; database: string; redis: string; rls: string; timestamp: string }> {
    const [database, cache] = await Promise.all([this.prisma.isHealthy(), this.redis.isHealthy()]);
    const rls = this.rls.status();
    return {
      status: database && cache && rls !== 'degraded' ? 'ok' : 'degraded',
      database: database ? 'up' : 'down',
      redis: cache ? 'up' : 'down',
      rls,
      timestamp: new Date().toISOString(),
    };
  }
}
