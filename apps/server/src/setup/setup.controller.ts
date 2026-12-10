import { Body, Controller, ForbiddenException, Get, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { setupRequestSchema, type SetupRequest, type SetupStatus } from '@dreamstudio/shared';
import { AuthService } from '../auth/auth.service';
import { createCompanyUser } from '../auth/create-user';
import { Public } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';
import { RATE_LIMITS } from '../common/rate-limit';

/** First run: creates the company and its first admin. Works only while there are no users. */
@Public()
@Controller('setup')
export class SetupController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
  ) {}

  /** `GET /api/setup` — does the app still need its first admin? */
  @Get()
  async status(): Promise<SetupStatus> {
    return { needsSetup: (await this.prisma.user.count()) === 0 };
  }

  /** `POST /api/setup` — create the company + first admin. The client signs in afterwards. */
  @Throttle({ default: RATE_LIMITS.setup })
  @Post()
  async run(
    @Body(new ZodValidationPipe(setupRequestSchema)) body: SetupRequest,
  ): Promise<SetupStatus> {
    if ((await this.prisma.user.count()) > 0) {
      throw new ForbiddenException('Setup is already done. Please sign in.');
    }
    // Reuse the company created before login existed (keeps its projects), or create one.
    const existing = await this.prisma.company.findFirst({ orderBy: { createdAt: 'asc' } });
    const company = existing
      ? await this.prisma.company.update({
          where: { id: existing.id },
          data: { name: body.companyName },
        })
      : await this.prisma.company.create({ data: { name: body.companyName } });

    await createCompanyUser(this.authService, this.prisma, {
      name: body.name,
      email: body.email,
      password: body.password,
      role: 'admin',
      companyId: company.id,
    });
    return { needsSetup: false };
  }
}
