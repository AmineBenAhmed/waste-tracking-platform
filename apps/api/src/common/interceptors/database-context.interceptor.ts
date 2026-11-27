import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { defer, lastValueFrom, Observable } from 'rxjs';
import type { AuthenticatedRequest } from '../../identity/access/access.types';
import { DatabaseContextService } from '../prisma/database-context.service';

@Injectable()
export class DatabaseContextInterceptor implements NestInterceptor {
  constructor(private readonly context: DatabaseContextService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.user?.id;
    if (!userId) return next.handle();
    return defer(() => this.context.runAsUser(userId, () => lastValueFrom(next.handle())));
  }
}
