import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module';
import { AuthModule } from '../auth/auth.module';
import { RbacService } from './rbac.service';
import { RbacController } from './rbac.controller';
import { PermissionGuard } from './permission.guard';
@Module({imports:[InfrastructureModule,AuthModule],providers:[RbacService,PermissionGuard],controllers:[RbacController],exports:[RbacService,PermissionGuard]})
export class RbacModule {}
