import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import {
  aiFeatureSchema,
  MAX_RENDER_FILE_BYTES,
  type AiFeature,
  type AiJob,
  type CurrentUser as CurrentUserData,
} from '@dreamstudio/shared';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RATE_LIMITS } from '../common/rate-limit';
import { AiJobsService, type UpscaleFiles } from './ai-jobs.service';

/** Longer AI tasks: 4K upscaling (Step C). */
@Controller()
export class AiJobsController {
  constructor(private readonly jobs: AiJobsService) {}

  /**
   * `POST /api/renders/:id/upscale` — starts a 4K copy of a saved image (costs money). Optional
   * multipart files from the Photoreal window: `source` (the image without the logo, PNG) and
   * `overlay` (the logo layer at 4K, PNG).
   */
  @Throttle({ default: RATE_LIMITS.aiUpscale })
  @Post('renders/:id/upscale')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'source', maxCount: 1 },
        { name: 'overlay', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_RENDER_FILE_BYTES } },
    ),
  )
  upscale(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: { source?: { buffer: Buffer }[]; overlay?: { buffer: Buffer }[] } = {},
  ): Promise<AiJob> {
    const upload: UpscaleFiles = { source: files?.source?.[0], overlay: files?.overlay?.[0] };
    return this.jobs.startUpscale(user, id, upload);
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
