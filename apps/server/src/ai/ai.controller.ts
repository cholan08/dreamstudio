import { BadRequestException, Body, Controller, Get, Put, Query } from '@nestjs/common';
import {
  aiMonthSchema,
  aiSettingsInputSchema,
  type AiSettingsInput,
  type AiStatus,
  type AiUsageSummary,
  type CurrentUser as CurrentUserData,
} from '@dreamstudio/shared';
import { AdminOnly, CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AiBudgetService } from './ai-budget.service';

/** AI switch, monthly limit and usage (the AI features themselves live in their own modules). */
@Controller('ai')
export class AiController {
  constructor(private readonly budget: AiBudgetService) {}

  /** `GET /api/ai/status` — can AI be used now? (everyone) */
  @Get('status')
  status(@CurrentUser() user: CurrentUserData): Promise<AiStatus> {
    return this.budget.status(user.companyId);
  }

  /** `PUT /api/ai/settings` — switch and monthly limit (admins). */
  @AdminOnly()
  @Put('settings')
  save(
    @CurrentUser() user: CurrentUserData,
    @Body(new ZodValidationPipe(aiSettingsInputSchema)) body: AiSettingsInput,
  ): Promise<AiStatus> {
    return this.budget.saveSettings(user.companyId, body);
  }

  /** `GET /api/ai/usage?month=2026-12` — costs per feature and the latest calls (admins). */
  @AdminOnly()
  @Get('usage')
  usage(
    @CurrentUser() user: CurrentUserData,
    @Query('month') month?: string,
  ): Promise<AiUsageSummary> {
    if (month !== undefined && !aiMonthSchema.safeParse(month).success) {
      throw new BadRequestException('Use a month like 2026-12.');
    }
    return this.budget.usage(user.companyId, month);
  }
}
