import { Injectable } from '@nestjs/common';
import type { IncomingHttpHeaders } from 'node:http';
import { fromNodeHeaders } from 'better-auth/node';
import { PrismaService } from '../prisma/prisma.service';
import { createAuth, type Auth } from './auth.factory';

/** Holds the Better Auth instance (also mounted on /api/auth/* in main.ts). */
@Injectable()
export class AuthService {
  readonly auth: Auth;

  constructor(prisma: PrismaService) {
    this.auth = createAuth(prisma);
  }

  /** The session of a request, or null when not signed in. */
  getSession(headers: IncomingHttpHeaders) {
    return this.auth.api.getSession({ headers: fromNodeHeaders(headers) });
  }
}
