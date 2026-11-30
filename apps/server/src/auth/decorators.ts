import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { CurrentUser as CurrentUserData } from '@dreamstudio/shared';

export const IS_PUBLIC_KEY = 'isPublic';
export const ADMIN_ONLY_KEY = 'adminOnly';

/** Route works without signing in (health check, first-run setup). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Route only for admins. */
export const AdminOnly = () => SetMetadata(ADMIN_ONLY_KEY, true);

export interface AuthenticatedRequest {
  headers: import('node:http').IncomingHttpHeaders;
  user?: CurrentUserData;
}

/** The signed-in user (set by AuthGuard), e.g. `@CurrentUser() user: CurrentUser`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): CurrentUserData => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) throw new Error('CurrentUser used on a route without AuthGuard.');
    return request.user;
  },
);
