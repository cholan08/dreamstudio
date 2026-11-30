import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { FurnitureController } from './furniture.controller';
import { FurnitureService } from './furniture.service';

@Module({
  imports: [StorageModule],
  controllers: [FurnitureController],
  providers: [FurnitureService],
})
export class FurnitureModule {}
