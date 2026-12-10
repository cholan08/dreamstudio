import { Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  aiFeatureSchema,
  type AiFeature,
  type AiJob,
  type CurrentUser as CurrentUserData,
} from '@dreamstudio/shared';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RATE_LIMITS } from '../common/rate-limit';
import { AiJobsService } from './ai-jobs.service';

/** Longer AI tasks: 4K upscaling (Step C). */
@Controller()
export class AiJobsController {
  constructor(private readonly jobs: AiJobsService) {}

  /** `POST /api/renders/:id/upscale` — starts a 4K copy of a saved image (costs money). */
  @Throttle({ default: RATE_LIMITS.aiUpscale })
  @Post('renders/:id/upscale')
  upscale(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AiJob> {
    return this.jobs.startUpscale(user, id);
  }

  /** `GET /api/ai/jobs?feature=UPSCALE` — recent jobs; open ones are checked at fal first. */
  @Get('ai/jobs')
  list(
    @CurrentUser() user: CurrentUserData,
    @Query('feature', new ZodValidationPipe(aiFeatureSchema)) feature: AiFeature,
  ): Promise<AiJob[]> {
    return this.jobs.list(user.companyId, feature);
  }
}
