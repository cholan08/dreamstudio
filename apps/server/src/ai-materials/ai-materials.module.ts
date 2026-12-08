import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { StorageModule } from '../storage/storage.module';
import { AiMaterialsController } from './ai-materials.controller';
import { AiMaterialsService } from './ai-materials.service';

/** Step A of the AI plan: material suggestions for an imported design. */
@Module({
  imports: [AiModule, StorageModule],
  controllers: [AiMaterialsController],
  providers: [AiMaterialsService],
})
export class AiMaterialsModule {}
