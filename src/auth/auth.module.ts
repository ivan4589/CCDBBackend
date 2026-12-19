import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthMailService } from './mail.service';
import { GoogleService } from './google.service';
import { GoogleChallengeService } from './google-challenge.service';
import { LocalAuthRateGuard } from './local-rate.guard';
import { AuthGuard } from './auth-guard';
@Module({imports:[InfrastructureModule],controllers:[AuthController],providers:[AuthService,AuthMailService,GoogleService,GoogleChallengeService,LocalAuthRateGuard,AuthGuard],exports:[AuthService,AuthGuard]})
export class AuthModule {}
