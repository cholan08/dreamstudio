import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { toNodeHandler } from 'better-auth/node';
import { API_PREFIX } from '@dreamstudio/shared';
import { AppModule } from './app.module';
import { AuthService } from './auth/auth.service';

async function bootstrap() {
  // Local settings (DATABASE_URL, BETTER_AUTH_SECRET…). On Railway these are real environment variables.
  if (existsSync('.env')) process.loadEnvFile('.env');

  // Body parsing is added below, AFTER the login handler: Better Auth must read raw requests.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });

  app.enableCors({
    origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
    credentials: true,
  });

  // Login routes (sign in, sign out, session…) handled by Better Auth.
  const { auth } = app.get(AuthService);
  app.getHttpAdapter().getInstance().all('/api/auth/{*any}', toNodeHandler(auth));

  // 5 MB: a saved scene of a very large design (thousands of parts) can exceed 1 MB.
  app.useBodyParser('json', { limit: '5mb' });
  app.useBodyParser('urlencoded', { extended: true });

  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`Server running at http://localhost:${port}/${API_PREFIX}`);
}

void bootstrap();
