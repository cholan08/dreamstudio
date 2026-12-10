import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';
import { throttlerOptions } from './common/rate-limit';
import { AiModule } from './ai/ai.module';
import { AiAssistantModule } from './ai-assistant/ai-assistant.module';
import { AiJobsModule } from './ai-jobs/ai-jobs.module';
import { AiMaterialsModule } from './ai-materials/ai-materials.module';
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
    // Sentry (does nothing when SENTRY_DSN is not set — see instrument.ts).
    SentryModule.forRoot(),
    // Rate limits (guard in AuthModule, limits in common/rate-limit.ts). Async: read when the
    // app starts, after main.ts has loaded .env.
    ThrottlerModule.forRootAsync({ useFactory: () => throttlerOptions() }),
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
    AiModule,
    AiMaterialsModule,
    AiAssistantModule,
    AiJobsModule,
  ],
  // Reports unexpected errors to Sentry. HttpExceptions (401, 404, validation…) are normal
  // responses and are not reported.
  providers: [{ provide: APP_FILTER, useClass: SentryGlobalFilter }],
})
export class AppModule {}
