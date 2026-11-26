import { SetMetadata } from '@nestjs/common';
import type { Permission } from '@wtp/shared-types';

export const IS_PUBLIC_KEY = 'wtp:isPublic';
export const PERMISSIONS_KEY = 'wtp:permissions';

export function Public(): MethodDecorator & ClassDecorator {
  return SetMetadata(IS_PUBLIC_KEY, true);
}

export function RequirePermissions(...permissions: Permission[]): MethodDecorator & ClassDecorator {
  return SetMetadata(PERMISSIONS_KEY, permissions);
}
