import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import { ADMIN_ONLY_KEY, IS_PUBLIC_KEY, type AuthenticatedRequest } from './decorators';

/**
 * Runs before every route: requires a signed-in user who belongs to a company,
 * and an admin for routes marked @AdminOnly(). Routes marked @Public() skip it.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const result = await this.authService.getSession(request.headers);
    if (!result) throw new UnauthorizedException('Please sign in.');

    // Company and role come from our database, never from the client.
    const record = await this.prisma.user.findUnique({
      where: { id: result.user.id },
      select: { role: true, banned: true, companyId: true, company: { select: { name: true } } },
    });
    if (!record?.companyId || !record.company) {
      throw new ForbiddenException('Your account is not linked to a company. Ask an admin.');
    }
    // Removing access also ends the sessions; this catches any request still on its way.
    if (record.banned) {
      throw new ForbiddenException('Your access was removed. Please ask an admin of your company.');
    }
    request.user = {
      id: result.user.id,
      name: result.user.name,
      email: result.user.email,
      role: record.role === 'admin' ? 'admin' : 'designer',
      companyId: record.companyId,
      companyName: record.company.name,
    };

    if (
      this.reflector.getAllAndOverride<boolean>(ADMIN_ONLY_KEY, targets) &&
      request.user.role !== 'admin'
    ) {
      throw new ForbiddenException('Only admins can do this.');
    }
    return true;
  }
}
