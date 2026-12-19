import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module';
import { AuthModule } from '../auth/auth.module';
import { RbacModule } from '../rbac/rbac.module';
import { MembersService } from './members.service';
import { DocumentsService } from './documents.service';
import { MembersController } from './members.controller';
@Module({imports:[InfrastructureModule,AuthModule,RbacModule],controllers:[MembersController],providers:[MembersService,DocumentsService],exports:[MembersService]})
export class MembersModule {}
