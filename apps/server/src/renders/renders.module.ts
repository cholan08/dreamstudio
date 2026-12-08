import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { RendersController } from './renders.controller';
import { RendersService } from './renders.service';

@Module({
  imports: [StorageModule],
  controllers: [RendersController],
  providers: [RendersService],
  exports: [RendersService],
})
export class RendersModule {}
