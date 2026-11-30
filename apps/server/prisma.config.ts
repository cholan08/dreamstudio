import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma 7 does not read .env by itself. Locally the values come from apps/server/.env;
// on Railway they are real environment variables.
if (existsSync('.env')) process.loadEnvFile('.env');

/**
 * Migrations need Neon's direct address. The app uses the pooled one (host ends in "-pooler"),
 * and the direct address is the same without "-pooler". DIRECT_DATABASE_URL overrides this.
 */
function migrationUrl(): string {
  if (process.env.DIRECT_DATABASE_URL) return process.env.DIRECT_DATABASE_URL;
  return (process.env.DATABASE_URL ?? '').replace('-pooler.', '.');
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: migrationUrl() },
});
