import { Module } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { LocalStorageService } from './local-storage.service';
import { MailHealthService } from './mail-health.service';

@Module({
  providers: [DatabaseService, LocalStorageService, MailHealthService],
  exports: [DatabaseService, LocalStorageService, MailHealthService],
})
export class InfrastructureModule {}
