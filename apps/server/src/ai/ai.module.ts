import { Module } from '@nestjs/common';
import { AiBudgetService } from './ai-budget.service';
import { AiController } from './ai.controller';
import { AnthropicService } from './anthropic.service';
import { FalService } from './fal.service';

/**
 * Phase 2 AI (docs/AI-PLAN.md): company switch, monthly limit, usage records, and the Claude
 * client. Feature modules import this module and call AnthropicService.
 */
@Module({
  controllers: [AiController],
  providers: [AiBudgetService, AnthropicService, FalService],
  exports: [AiBudgetService, AnthropicService, FalService],
})
export class AiModule {}
