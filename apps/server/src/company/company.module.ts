import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { CompanyController } from './company.controller';

@Module({ imports: [StorageModule], controllers: [CompanyController] })
export class CompanyModule {}
