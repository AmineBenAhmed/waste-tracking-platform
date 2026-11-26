import type { Request } from 'express';
import type { RequestMeta } from '../auth/auth.service';
import type { AuthenticatedRequest } from '../access/access.types';

export function requestMeta(request: AuthenticatedRequest | Request): RequestMeta {
  return {
    ipAddress: request.ip,
    userAgent: typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : undefined,
    correlationId:
      ('correlationId' in request && request.correlationId) ||
      (typeof request.headers['x-correlation-id'] === 'string' ? request.headers['x-correlation-id'] : undefined),
  };
}
