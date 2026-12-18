import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Client } from 'pg';
import { validateLocalEnvironment } from './config/local-environment';

@Controller('health')
export class HealthController {
  @Get()
  live() {
    return { status: 'ok', service: 'ccdb-backend' };
  }

  @Get('ready')
  async ready() {
    const config = validateLocalEnvironment(process.env);
    const client = new Client({
      connectionString: config.postgresConnectionString,
      connectionTimeoutMillis: 3000,
      query_timeout: 3000,
    });
    try {
      await client.connect();
      await client.query('SELECT 1');
      return { status: 'ok', database: 'ok' };
    } catch {
      throw new ServiceUnavailableException('PostgreSQL local no disponible');
    } finally {
      await client.end().catch(() => undefined);
    }
  }
}
