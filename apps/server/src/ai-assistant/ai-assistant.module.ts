import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { AiAssistantController } from './ai-assistant.controller';
import { AiAssistantService } from './ai-assistant.service';

/** Step B of the AI plan: the design assistant. */
@Module({
  imports: [AiModule],
  controllers: [AiAssistantController],
  providers: [AiAssistantService],
})
export class AiAssistantModule {}
