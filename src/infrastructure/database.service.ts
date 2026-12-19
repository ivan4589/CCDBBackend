import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import { validateLocalEnvironment } from '../config/local-environment';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private pool?: Pool;

  async ping(): Promise<void> {
    this.pool ??= new Pool({
      connectionString: validateLocalEnvironment(process.env).postgresConnectionString,
      max: 5,
      connectionTimeoutMillis: 3000,
      query_timeout: 3000,
      idleTimeoutMillis: 10000,
    });
    await this.pool.query('SELECT 1');
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool?.end();
  }
}
