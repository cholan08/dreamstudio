import { Controller, Get } from '@nestjs/common';
import type { CurrentUser as CurrentUserData } from '@dreamstudio/shared';
import { CurrentUser } from './decorators';

@Controller('me')
export class MeController {
  /** `GET /api/me` — the signed-in user, their role and company. */
  @Get()
  me(@CurrentUser() user: CurrentUserData): CurrentUserData {
    return user;
  }
}
