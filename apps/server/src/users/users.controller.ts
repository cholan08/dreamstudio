import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  createUserRequestSchema,
  setUserAccessRequestSchema,
  setUserPasswordRequestSchema,
  type CreateUserRequest,
  type CurrentUser as CurrentUserData,
  type SetUserAccessRequest,
  type SetUserPasswordRequest,
  type UserSummary,
} from '@dreamstudio/shared';
import { AuthService } from '../auth/auth.service';
import { createCompanyUser } from '../auth/create-user';
import { AdminOnly, CurrentUser } from '../auth/decorators';
import { RATE_LIMITS } from '../common/rate-limit';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';

const userChanges = { default: RATE_LIMITS.userChanges };

/**
 * User management for admins: the people of their own company. There is no email sending yet,
 * so admins set first passwords and new ones when someone forgets theirs.
 */
@AdminOnly()
@Controller('users')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
  ) {}

  /** `GET /api/users` */
  @Get()
  async list(@CurrentUser() me: CurrentUserData): Promise<UserSummary[]> {
    const users = await this.prisma.user.findMany({
      where: { companyId: me.companyId },
      orderBy: { createdAt: 'asc' },
    });
    return users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role === 'admin' ? 'admin' : 'designer',
      createdAt: user.createdAt.toISOString(),
      active: !user.banned,
    }));
  }

  /** `POST /api/users` — add a person to the company. */
  @Throttle(userChanges)
  @Post()
  async create(
    @CurrentUser() me: CurrentUserData,
    @Body(new ZodValidationPipe(createUserRequestSchema)) body: CreateUserRequest,
  ): Promise<UserSummary[]> {
    await createCompanyUser(this.authService, this.prisma, { ...body, companyId: me.companyId });
    return this.list(me);
  }

  /**
   * `PUT /api/users/:id/password` — a new password for someone who forgot theirs. Ends all their
   * sessions (they sign in again with the new one). Your own: "Change my password".
   */
  @Throttle(userChanges)
  @Put(':id/password')
  async setPassword(
    @CurrentUser() me: CurrentUserData,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(setUserPasswordRequestSchema)) body: SetUserPasswordRequest,
  ): Promise<UserSummary[]> {
    await this.findColleague(me, id, 'Use "Change my password" for your own account.');
    const context = await this.authService.auth.$context;
    await context.internalAdapter.updatePassword(id, await context.password.hash(body.password));
    await context.internalAdapter.deleteUserSessions(id);
    return this.list(me);
  }

  /**
   * `PUT /api/users/:id/access` — remove someone's access (they cannot sign in, open sessions
   * end at once) or give it back. Their projects and images stay with the company.
   */
  @Throttle(userChanges)
  @Put(':id/access')
  async setAccess(
    @CurrentUser() me: CurrentUserData,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(setUserAccessRequestSchema)) body: SetUserAccessRequest,
  ): Promise<UserSummary[]> {
    await this.findColleague(me, id, 'You cannot change your own access.');
    await this.prisma.user.update({
      where: { id },
      data: body.active
        ? { banned: false, banReason: null, banExpires: null }
        : { banned: true, banReason: `Access removed by ${me.email}`, banExpires: null },
    });
    if (!body.active) {
      const context = await this.authService.auth.$context;
      await context.internalAdapter.deleteUserSessions(id);
    }
    return this.list(me);
  }

  /** Someone else in the admin's own company (never another company, never the admin). */
  private async findColleague(me: CurrentUserData, id: string, ownMessage: string): Promise<void> {
    if (id === me.id) throw new BadRequestException(ownMessage);
    const user = await this.prisma.user.findFirst({
      where: { id, companyId: me.companyId },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('User not found.');
  }
}
