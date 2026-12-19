import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { HealthController } from './health.controller';
import { InfrastructureModule } from './infrastructure/infrastructure.module';

import { AuthModule } from './auth/auth.module';

import { RbacModule } from './rbac/rbac.module';

@Module({
  imports: [InfrastructureModule, AuthModule, RbacModule],
  controllers: [AppController, HealthController],
  providers: [AppService],
})
export class AppModule {}
