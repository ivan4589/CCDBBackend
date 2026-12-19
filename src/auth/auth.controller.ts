import { Body, Controller, Get, Headers, Post, UnauthorizedException, Header, HttpCode, UseGuards, Req, Res, BadRequestException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto,LoginDto,EmailDto,OtpDto,ResetDto,RefreshDto,ChangeDto,TotpDto,RevokeDto,GoogleDto,GoogleLinkDto,EnrollDto,GoogleRegisterDto } from './dto';

import type { Request, Response } from 'express';
import { sessionResponse, refreshBody, clearSession, isBrowser } from './browser-session';
import { GoogleService } from './google.service';
import { GoogleChallengeService } from './google-challenge.service';
import { LocalAuthRateGuard } from './local-rate.guard';
@Controller('auth')
@UseGuards(LocalAuthRateGuard)
export class AuthController {
  constructor(private auth:AuthService,private google:GoogleService,private challenges:GoogleChallengeService){}
  private token(h:string|undefined){if(!h?.startsWith('Bearer '))throw new UnauthorizedException();return h.slice(7);}
  @Header('Cache-Control','no-store')
  @Post('google/challenge') @HttpCode(200) googleChallenge(){return this.challenges.issue();}
  @Header('Cache-Control','no-store')
  @Post('google/login') @HttpCode(200) async googleLogin(@Body() d:GoogleDto,@Req() req:Request,@Res({passthrough:true}) res:Response){this.challenges.consume(d.nonce);const g=await this.google.validate(d.idToken,d.nonce);return sessionResponse(req,res,await this.auth.googleLogin(g.subject,g.email,d.segundoFactor));}
  @Header('Cache-Control','no-store')
  @Post('google/register') @HttpCode(200) async googleRegister(@Body() d:GoogleRegisterDto){this.challenges.consume(d.nonce);const g=await this.google.validate(d.idToken,d.nonce);return this.auth.googleRegister(g.subject,g.email,d);}
  @Header('Cache-Control','no-store')
  @Post('google/link') @HttpCode(200) async googleLink(@Headers('authorization') h:string,@Body() d:GoogleLinkDto){const p=await this.auth.authenticate(this.token(h));this.challenges.consume(d.nonce);const g=await this.google.validate(d.idToken,d.nonce);return this.auth.linkGoogle(p,g.subject,g.email,d.contrasena);}
  @Header('Cache-Control','no-store')
  @Post('register') @HttpCode(200) register(@Body() d:RegisterDto){return this.auth.register(d);}
  @Header('Cache-Control','no-store')
  @Post('verify-email') @HttpCode(200) verify(@Body() d:OtpDto){return this.auth.consume(d.correo,d.codigo,'VERIFICAR_CORREO');}
  @Header('Cache-Control','no-store')
  @Post('resend') @HttpCode(200) resend(@Body() d:EmailDto){return this.auth.requestCode(d.correo,'VERIFICAR_CORREO');}
  @Header('Cache-Control','no-store')
  @Post('forgot-password') @HttpCode(200) forgot(@Body() d:EmailDto){return this.auth.requestCode(d.correo,'RECUPERAR_CONTRASENA');}
  @Header('Cache-Control','no-store')
  @Post('reset-password') @HttpCode(200) reset(@Body() d:ResetDto){return this.auth.consume(d.correo,d.codigo,'RECUPERAR_CONTRASENA',d.contrasena);}
  @Header('Cache-Control','no-store')
  @Post('login') @HttpCode(200) async login(@Body() d:LoginDto,@Req() req:Request,@Res({passthrough:true}) res:Response){return sessionResponse(req,res,await this.auth.login(d));}
  @Header('Cache-Control','no-store')
  @Post('refresh') @HttpCode(200) async refresh(@Body() d:unknown,@Req() req:Request,@Res({passthrough:true}) res:Response){const b=refreshBody(req,d) as Partial<RefreshDto>|null;if(!b||Object.keys(b).some(k=>k!=='refreshToken')||typeof b.refreshToken!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(b.refreshToken))throw new BadRequestException('Refresh token inválido');return sessionResponse(req,res,await this.auth.refresh(b.refreshToken));}
  @Header('Cache-Control','no-store')
  @Get('me') async me(@Headers('authorization') h:string){return this.auth.me(await this.auth.authenticate(this.token(h),true));}
  @Header('Cache-Control','no-store')
  @Get('sessions') async sessions(@Headers('authorization') h:string){return this.auth.sessions(await this.auth.authenticate(this.token(h)));}
  @Header('Cache-Control','no-store')
  @Post('logout') @HttpCode(200) async logout(@Headers('authorization') h:string,@Req() req:Request,@Res({passthrough:true}) res:Response){try{const p=await this.auth.authenticate(this.token(h),true);return await this.auth.revoke(p,p.sessionId);}finally{if(isBrowser(req))clearSession(res);}}
  @Header('Cache-Control','no-store')
  @Post('sessions/revoke') @HttpCode(200) async revoke(@Headers('authorization') h:string,@Body() d:RevokeDto){return this.auth.revoke(await this.auth.authenticate(this.token(h)),d.id);}
  @Header('Cache-Control','no-store')
  @Post('change-password') @HttpCode(200) async change(@Headers('authorization') h:string,@Body() d:ChangeDto,@Req() req:Request,@Res({passthrough:true}) res:Response){const result=await this.auth.change(await this.auth.authenticate(this.token(h)),d.actual,d.nueva);if(isBrowser(req))clearSession(res);return result;}
  @Header('Cache-Control','no-store')
  @Post('totp/enroll') @HttpCode(200) async enroll(@Headers('authorization') h:string,@Body() d:EnrollDto){return this.auth.enroll(await this.auth.authenticate(this.token(h),true),d.contrasena);}
  @Header('Cache-Control','no-store')
  @Post('totp/confirm') @HttpCode(200) async confirm(@Headers('authorization') h:string,@Body() d:TotpDto){return this.auth.confirmFactor(await this.auth.authenticate(this.token(h),true),d.codigo);}
}
