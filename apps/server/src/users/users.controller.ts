import { Body, Controller, Get, Post } from '@nestjs/common';
import {
  createUserRequestSchema,
  type CreateUserRequest,
  type CurrentUser as CurrentUserData,
  type UserSummary,
} from '@dreamstudio/shared';
import { AuthService } from '../auth/auth.service';
import { createCompanyUser } from '../auth/create-user';
import { AdminOnly, CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';

/** User management for admins: the people of their own company. */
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
    }));
  }

  /** `POST /api/users` — add a person to the company. */
  @Post()
  async create(
    @CurrentUser() me: CurrentUserData,
    @Body(new ZodValidationPipe(createUserRequestSchema)) body: CreateUserRequest,
  ): Promise<UserSummary[]> {
    await createCompanyUser(this.authService, this.prisma, { ...body, companyId: me.companyId });
    return this.list(me);
  }
}
