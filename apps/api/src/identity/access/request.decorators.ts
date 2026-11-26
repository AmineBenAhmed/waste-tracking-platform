import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AccessContext, AuthenticatedRequest, AuthUser } from './access.types';

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthUser | undefined => {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  return request.user;
});

export const Access = createParamDecorator((_data: unknown, context: ExecutionContext): AccessContext | undefined => {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  return request.access;
});
