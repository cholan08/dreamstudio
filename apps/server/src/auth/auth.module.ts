import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AppThrottlerGuard } from '../common/rate-limit';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { MeController } from './me.controller';

/**
 * Login for the whole app: every route requires a signed-in user unless marked @Public().
 * Then the rate limit — registered right after, so it counts per signed-in user.
 */
@Global()
@Module({
  controllers: [MeController],
  providers: [
    AuthService,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
