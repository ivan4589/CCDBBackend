import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { PrismaClient } from '../generated/prisma/client';
import { validateLocalEnvironment } from '../config/local-environment';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private client?: Promise<PrismaClient>;

  // Lazy creation allows isolated HTTP tests to override this provider.
  getClient(): Promise<PrismaClient> {
    this.client ??= this.createClient().catch((error: unknown) => {
      this.client = undefined;
      throw error;
    });
    return this.client;
  }

  private async createClient(): Promise<PrismaClient> {
    const config = validateLocalEnvironment(process.env);
    const [{ PrismaClient }, { PrismaPg }] = await Promise.all([
      import('../generated/prisma/client.js'),
      import('@prisma/adapter-pg'),
    ]);
    const adapter = new PrismaPg({
      connectionString: config.postgresConnectionString,
      max: 5,
      connectionTimeoutMillis: 3000,
      query_timeout: 3000,
      idleTimeoutMillis: 10000,
    });
    return new PrismaClient({ adapter });
  }

  async ping(): Promise<void> {
    const client = await this.getClient();
    await client.$queryRaw`SELECT 1`;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      const client = await this.client.catch(() => undefined);
      await client?.$disconnect();
    }
  }
}
