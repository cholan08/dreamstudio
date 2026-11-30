import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { CompanyModule } from './company/company.module';
import { FurnitureModule } from './furniture/furniture.module';
import { HealthModule } from './health/health.module';
import { ImportsModule } from './imports/imports.module';
import { MaterialsModule } from './materials/materials.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProjectsModule } from './projects/projects.module';
import { RendersModule } from './renders/renders.module';
import { ScenesModule } from './scenes/scenes.module';
import { SetupModule } from './setup/setup.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    HealthModule,
    SetupModule,
    UsersModule,
    ImportsModule,
    ProjectsModule,
    ScenesModule,
    MaterialsModule,
    FurnitureModule,
    RendersModule,
    CompanyModule,
  ],
})
export class AppModule {}
