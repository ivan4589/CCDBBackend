import { DemoModule } from './demo/demo.module';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { HealthController } from './health.controller';
import { InfrastructureModule } from './infrastructure/infrastructure.module';

import { AuthModule } from './auth/auth.module';

import { RbacModule } from './rbac/rbac.module';

import { MembersModule } from './members/members.module';

@Module({
  imports: [InfrastructureModule, AuthModule, RbacModule, MembersModule, DemoModule],
  controllers: [AppController, HealthController],
  providers: [AppService],
})
export class AppModule {}
