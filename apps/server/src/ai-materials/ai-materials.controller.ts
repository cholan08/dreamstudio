import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  runMaterialMatchSchema,
  type CurrentUser as CurrentUserData,
  type MaterialSuggestions,
  type RunMaterialMatch,
} from '@dreamstudio/shared';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RATE_LIMITS } from '../common/rate-limit';
import { AiMaterialsService } from './ai-materials.service';

/** AI material suggestions for one version (import) of a project. */
@Controller('imports')
export class AiMaterialsController {
  constructor(private readonly service: AiMaterialsService) {}

  /** `GET /api/imports/:importId/ai/material-suggestions` — the latest ones (free). */
  @Get(':importId/ai/material-suggestions')
  async get(
    @CurrentUser() user: CurrentUserData,
    @Param('importId', ParseUUIDPipe) importId: string,
  ): Promise<{ result: MaterialSuggestions | null }> {
    return { result: await this.service.get(user.companyId, importId) };
  }

  /** `POST /api/imports/:importId/ai/material-suggestions` — asks Claude (costs money). */
  @Throttle({ default: RATE_LIMITS.aiMaterials })
  @Post(':importId/ai/material-suggestions')
  async run(
    @CurrentUser() user: CurrentUserData,
    @Param('importId', ParseUUIDPipe) importId: string,
    @Body(new ZodValidationPipe(runMaterialMatchSchema)) body: RunMaterialMatch,
  ): Promise<{ result: MaterialSuggestions }> {
    return { result: await this.service.run(user.companyId, user.id, importId, body.all) };
  }
}
