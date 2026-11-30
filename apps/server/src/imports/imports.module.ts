import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { ImportConverterService } from './import-converter.service';
import { ImportSyncService } from './import-sync.service';
import { ImportsController } from './imports.controller';
import { ImportsService } from './imports.service';

@Module({
  imports: [StorageModule],
  controllers: [ImportsController],
  providers: [ImportsService, ImportConverterService, ImportSyncService],
  exports: [ImportsService],
})
export class ImportsModule {}
