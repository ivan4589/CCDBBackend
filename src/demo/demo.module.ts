import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module';
import { AuthModule } from '../auth/auth.module';
import { RbacModule } from '../rbac/rbac.module';
import { DemoController } from './demo.controller';
import { DemoService } from './demo.service';
@Module({imports:[InfrastructureModule,AuthModule,RbacModule],controllers:[DemoController],providers:[DemoService]})
export class DemoModule {}
