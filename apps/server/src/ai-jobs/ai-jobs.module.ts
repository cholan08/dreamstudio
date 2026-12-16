import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { RendersModule } from '../renders/renders.module';
import { StorageModule } from '../storage/storage.module';
import { AiJobsController } from './ai-jobs.controller';
import { AiJobsService } from './ai-jobs.service';

/** Step C of the AI plan: longer AI tasks at fal.ai (4K upscaling). */
@Module({
  imports: [AiModule, RendersModule, StorageModule],
  controllers: [AiJobsController],
  providers: [AiJobsService],
})
export class AiJobsModule {}
