import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { HealthResponse } from '@dreamstudio/shared';
import { Public } from '../auth/decorators';

/** `GET /api/health` — lets the client (and hosting) check that the server is running. */
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return {
      status: 'ok',
      service: 'dreamstudio-server',
      time: new Date().toISOString(),
    };
  }
}
