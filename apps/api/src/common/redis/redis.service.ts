import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { readEnv } from '../../config/app-config';

@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis;
  private readonly url: string;

  constructor(config: ConfigService) {
    const env = readEnv(config);
    this.url = env.REDIS_URL;
    this.client = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
      enableReadyCheck: true,
    });
  }

  createWorkerClient(): Redis {
    return new Redis(this.url, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
      enableReadyCheck: true,
    });
  }

  async connect(): Promise<void> {
    if (this.client.status === 'wait') await this.client.connect();
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.connect();
      return (await this.client.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status !== 'end') this.client.disconnect();
  }
}
