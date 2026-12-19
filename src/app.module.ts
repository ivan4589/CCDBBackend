import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { HealthController } from './health.controller';
import { InfrastructureModule } from './infrastructure/infrastructure.module';

import { AuthModule } from './auth/auth.module';

@Module({
  imports: [InfrastructureModule, AuthModule],
  controllers: [AppController, HealthController],
  providers: [AppService],
})
export class AppModule {}
