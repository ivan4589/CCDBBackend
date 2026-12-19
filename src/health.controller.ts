import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from './infrastructure/database.service';
import { LocalStorageService } from './infrastructure/local-storage.service';
import { MailHealthService } from './infrastructure/mail-health.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly database: DatabaseService,
    private readonly storage: LocalStorageService,
    private readonly mail: MailHealthService,
  ) {}

  @Get()
  live() {
    return { status: 'ok', service: 'ccdb-backend' };
  }

  @Get('ready')
  async ready() {
    try {
      await this.database.ping();
      return { status: 'ok', database: 'ok' };
    } catch {
      throw new ServiceUnavailableException('PostgreSQL local no disponible');
    }
  }

  @Get('infrastructure')
  async infrastructure() {
    const results = await Promise.allSettled([
      this.database.ping(),
      this.mail.check(),
      this.storage.check(),
    ]);
    const statuses = results.map((result) =>
      result.status === 'fulfilled' ? 'ok' : 'unavailable',
    );
    const payload = {
      status: statuses.every((status) => status === 'ok') ? 'ok' : 'degraded',
      database: statuses[0],
      mailpit: statuses[1],
      storage: statuses[2],
    };
    if (payload.status !== 'ok') throw new ServiceUnavailableException(payload);
    return payload;
  }
}
