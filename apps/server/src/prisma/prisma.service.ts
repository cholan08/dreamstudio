import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

/**
 * Database access (Prisma 7 with the node-postgres adapter).
 * Uses DATABASE_URL — Neon's pooled address; migrations use the direct one (prisma.config.ts).
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error(
        'DATABASE_URL is missing. Add the Neon connection string to apps/server/.env.',
      );
    }
    // Neon's strings say sslmode=require; node-postgres already treats that as full certificate
    // checking but warns about it. Saying verify-full keeps the same secure behaviour, no warning.
    super({
      adapter: new PrismaPg({
        connectionString: connectionString.replace(/sslmode=require\b/, 'sslmode=verify-full'),
      }),
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
