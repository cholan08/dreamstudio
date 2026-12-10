// Sentry first: it must load before any other module to instrument it.
import './instrument';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { toNodeHandler } from 'better-auth/node';
import type { NextFunction, Request, Response } from 'express';
import { API_PREFIX } from '@dreamstudio/shared';
import { AppModule } from './app.module';
import { AuthService } from './auth/auth.service';
import { clientOrigins } from './common/client-origins';
import {
  checkHostingConfig,
  isBlockedAuthPath,
  isForeignRequest,
  isHostedOnHttps,
  securityHeaders,
  trustedOrigins,
} from './common/security';

/**
 * Before everything else (also the login routes and the built client): security headers,
 * requests from other websites refused, Better Auth's cross-company admin endpoints closed.
 */
function protect(app: NestExpressApplication): void {
  const server = app.getHttpAdapter().getInstance();
  server.disable('x-powered-by');
  const headers = Object.entries(securityHeaders(isHostedOnHttps()));
  const trusted = trustedOrigins();
  server.use((req: Request, res: Response, next: NextFunction) => {
    for (const [name, value] of headers) res.setHeader(name, value);
    if (isBlockedAuthPath(req.path)) {
      res.status(404).json({ statusCode: 404, message: 'Not found.' });
      return;
    }
    if (isForeignRequest(req.method, req.headers.origin, trusted)) {
      res.status(403).json({
        statusCode: 403,
        message: 'This request came from another website and was blocked.',
      });
      return;
    }
    next();
  });
}

/**
 * Hosting: the server also serves the built client (apps/client/dist), so app and API share
 * one address and the login cookie stays first-party. Turned on with SERVE_CLIENT=true;
 * in development Vite serves the client instead.
 */
function serveClient(app: NestExpressApplication): void {
  const clientDir = path.resolve(__dirname, '../../client/dist');
  const indexHtml = path.join(clientDir, 'index.html');
  if (!existsSync(indexHtml)) {
    throw new Error(`SERVE_CLIENT is on, but the client is not built (${indexHtml} is missing).`);
  }

  // Vite puts hashed files in assets/ — their content never changes, so they can be cached for good.
  app.useStaticAssets(path.join(clientDir, 'assets'), {
    prefix: '/assets',
    immutable: true,
    maxAge: '1y',
  });
  app.useStaticAssets(clientDir, { index: false });

  // Every other page address (/projects/…) gets index.html; React Router takes it from there.
  // API routes and missing files (paths with an extension) fall through to a normal 404.
  const apiPrefix = `/${API_PREFIX}`;
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isPage = req.method === 'GET' || req.method === 'HEAD';
    const isApi = req.path === apiPrefix || req.path.startsWith(`${apiPrefix}/`);
    if (!isPage || isApi || path.extname(req.path)) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexHtml);
  });
}

async function bootstrap() {
  // Local settings (DATABASE_URL, BETTER_AUTH_SECRET…). On Railway these are real environment variables.
  if (existsSync('.env')) process.loadEnvFile('.env');
  // Hosted: refuse to start without a sign-in secret; warn about weak settings (names only).
  for (const warning of checkHostingConfig()) console.warn(`Settings: ${warning}`);

  // Body parsing is added below, AFTER the login handler: Better Auth must read raw requests.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });

  app.enableCors({
    origin: clientOrigins(),
    credentials: true,
  });
  protect(app);

  // Login routes (sign in, sign out, session…) handled by Better Auth.
  const { auth } = app.get(AuthService);
  app.getHttpAdapter().getInstance().all('/api/auth/{*any}', toNodeHandler(auth));

  // 5 MB: a saved scene of a very large design (thousands of parts) can exceed 1 MB.
  app.useBodyParser('json', { limit: '5mb' });
  app.useBodyParser('urlencoded', { extended: true });

  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();

  if (process.env.SERVE_CLIENT === 'true') serveClient(app);

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`Server running at http://localhost:${port}/${API_PREFIX}`);
}

void bootstrap();
