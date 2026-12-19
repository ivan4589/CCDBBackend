import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module';
import { AuthModule } from '../auth/auth.module';
import { RbacService } from './rbac.service';
import { RbacController } from './rbac.controller';
@Module({imports:[InfrastructureModule,AuthModule],providers:[RbacService],controllers:[RbacController],exports:[RbacService]})
export class RbacModule {}
