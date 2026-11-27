import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';

export interface DatabaseContext {
  userId?: string;
  maintenance?: boolean;
  system?: boolean;
  outbox?: boolean;
  applied?: boolean;
}

@Injectable()
export class DatabaseContextService {
  private readonly storage = new AsyncLocalStorage<DatabaseContext>();

  run<T>(context: DatabaseContext, work: () => Promise<T>): Promise<T> {
    return this.storage.run(context, work);
  }

  runAsUser<T>(userId: string, work: () => Promise<T>): Promise<T> {
    return this.run({ userId }, work);
  }

  runAsSystem<T>(work: () => Promise<T>): Promise<T> {
    return this.run({ system: true }, work);
  }

  runAsMaintenance<T>(work: () => Promise<T>): Promise<T> {
    return this.run({ maintenance: true }, work);
  }

  snapshot(): DatabaseContext {
    return { ...(this.storage.getStore() ?? {}) };
  }

  setApplied(value: boolean): void {
    const store = this.storage.getStore();
    if (store) store.applied = value;
  }
}
