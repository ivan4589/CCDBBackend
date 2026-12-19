import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthMailService } from './mail.service';
@Module({imports:[InfrastructureModule],controllers:[AuthController],providers:[AuthService,AuthMailService],exports:[AuthService]})
export class AuthModule {}
