import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Observable } from 'rxjs';

export interface CorrelationRequest {
  correlationId?: string;
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
  res: { setHeader(name: string, value: string): void };
}

@Injectable()
export class CorrelationInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<CorrelationRequest>();
    const header = request.headers['x-correlation-id'];
    request.correlationId = (typeof header === 'string' && header ? header : randomUUID());
    request.res.setHeader('X-Correlation-Id', request.correlationId);
    return next.handle();
  }
}
