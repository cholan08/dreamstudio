import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  assistantRequestSchema,
  type AssistantRequest,
  type AssistantResponse,
  type CurrentUser as CurrentUserData,
} from '@dreamstudio/shared';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RATE_LIMITS } from '../common/rate-limit';
import { AiAssistantService } from './ai-assistant.service';

/** The design assistant in the editor (Assistant tool). */
@Controller('ai')
export class AiAssistantController {
  constructor(private readonly service: AiAssistantService) {}

  /** `POST /api/ai/assistant` — asks Claude (costs money); returns a reply and commands. */
  @Throttle({ default: RATE_LIMITS.aiAssistant })
  @Post('assistant')
  @HttpCode(200)
  ask(
    @CurrentUser() user: CurrentUserData,
    @Body(new ZodValidationPipe(assistantRequestSchema)) body: AssistantRequest,
  ): Promise<AssistantResponse> {
    return this.service.ask(user.companyId, user.id, body);
  }
}
