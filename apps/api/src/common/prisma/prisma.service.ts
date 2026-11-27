import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { readEnv } from '../../config/app-config';
import { Prisma, PrismaClient } from '../../generated/prisma/client';
import { DatabaseContextService, type DatabaseContext } from './database-context.service';

type TransactionOptions = {
  maxWait?: number;
  timeout?: number;
  isolationLevel?: Prisma.TransactionIsolationLevel;
};

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly context: DatabaseContextService;
  private readonly scoped: object;

  constructor(config: ConfigService, context: DatabaseContextService) {
    const env = readEnv(config);
    super({ adapter: new PrismaPg({ connectionString: env.DATABASE_APP_URL ?? env.DATABASE_URL }) });

    this.context = context;
    const scoped = this.$extends({
      query: {
        $allOperations: async ({ args, query }) => {
          const snapshot = context.snapshot();
          if (snapshot.applied) return query(args);
          const [, , result] = await this.transactionBatch([
            this.roleStatement(),
            this.contextStatement(snapshot),
            query(args) as Prisma.PrismaPromise<unknown>,
          ]);
          return result;
        },
      },
    });
    this.scoped = scoped;

    return new Proxy(this, {
      get(target, property) {
        if (
          typeof property === 'string' &&
          ['$connect', '$disconnect', '$transaction', '$executeRaw', '$queryRaw', 'onModuleInit', 'onModuleDestroy', 'isHealthy'].includes(property)
        ) {
          const value = Reflect.get(target, property) as unknown;
          return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
        }
        const value = Reflect.get(scoped, property) as unknown;
        return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(scoped) : value;
      },
    });
  }

  override $transaction<P extends Prisma.PrismaPromise<unknown>[]>(
    operations: [...P],
    options?: TransactionOptions,
  ): Promise<unknown[]>;
  override $transaction<R>(
    work: (tx: Prisma.TransactionClient) => Promise<R>,
    options?: TransactionOptions,
  ): Promise<R>;
  override $transaction<R>(
    arg: Prisma.PrismaPromise<unknown>[] | ((tx: Prisma.TransactionClient) => Promise<R>),
    options?: TransactionOptions,
  ): Promise<R | unknown[]> {
    if (Array.isArray(arg)) return super.$transaction(arg as never, options) as Promise<unknown[]>;
    const snapshot = this.context.snapshot();
    return super.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE wtp_app`;
      await this.applyContext(tx, snapshot);
      this.context.setApplied(true);
      try {
        return await arg(tx);
      } finally {
        this.context.setApplied(false);
      }
    }, options);
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  private transactionBatch(operations: Prisma.PrismaPromise<unknown>[]): Promise<unknown[]> {
    return super.$transaction(operations as never) as Promise<unknown[]>;
  }

  private roleStatement(): Prisma.PrismaPromise<unknown> {
    return super.$executeRaw`SET LOCAL ROLE wtp_app`;
  }

  private contextStatement(snapshot: DatabaseContext): Prisma.PrismaPromise<unknown> {
    return this.applyContextStatement(this as unknown as Prisma.TransactionClient, snapshot);
  }

  private async applyContext(client: Prisma.TransactionClient, snapshot: DatabaseContext): Promise<void> {
    await this.applyContextStatement(client, snapshot);
  }

  private applyContextStatement(
    client: Prisma.TransactionClient,
    snapshot: DatabaseContext,
  ): Prisma.PrismaPromise<unknown> {
    const userId = snapshot.userId ?? '';
    const maintenance = snapshot.maintenance ? 'on' : '';
    const system = snapshot.system ? 'on' : '';
    const outbox = snapshot.outbox ? 'on' : '';
    return client.$executeRaw`SELECT set_config('app.user_id', ${userId}, true), set_config('app.maintenance', ${maintenance}, true), set_config('app.system', ${system}, true), set_config('app.outbox', ${outbox}, true)`;
  }
}
