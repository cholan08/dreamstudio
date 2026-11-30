import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { AliasesController } from './aliases.controller';
import { MaterialsController } from './materials.controller';
import { MaterialsService } from './materials.service';

@Module({
  imports: [StorageModule],
  controllers: [MaterialsController, AliasesController],
  providers: [MaterialsService],
})
export class MaterialsModule {}
