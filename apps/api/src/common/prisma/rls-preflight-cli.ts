import { ConfigService } from '@nestjs/config';
import { parseAppEnv } from '@wtp/config';
import { DatabaseContextService } from './database-context.service';
import { PrismaService } from './prisma.service';
import { RlsPreflightService } from './rls-preflight.service';

parseAppEnv();

async function main(): Promise<void> {
  const config = new ConfigService(process.env);
  const context = new DatabaseContextService();
  const prisma = new PrismaService(config, context);
  const preflight = new RlsPreflightService(prisma, config);
  await prisma.onModuleInit();
  try {
    const report = await preflight.check();
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    if (!report.ok || (report.mode === 'strict' && !report.productionReady)) process.exitCode = 1;
  } finally {
    await prisma.onModuleDestroy();
  }
}

void main();
