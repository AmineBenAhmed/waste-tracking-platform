import { Prisma, PrismaClient } from '../src/generated/prisma/client';

export async function withMaintenance<T>(
  client: PrismaClient,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return client.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.maintenance', 'on', true)`;
    return work(tx);
  });
}
