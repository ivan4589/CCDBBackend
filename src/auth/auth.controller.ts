import { Body, Controller, Get, Headers, Post, UnauthorizedException, Header, HttpCode } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto,LoginDto,EmailDto,OtpDto,ResetDto,RefreshDto,ChangeDto,TotpDto,RevokeDto } from './dto';

@Controller('auth')
@Header('Cache-Control','no-store')
export class AuthController {
  constructor(private auth:AuthService){}
  private token(h:string|undefined){if(!h?.startsWith('Bearer '))throw new UnauthorizedException();return h.slice(7);}
  @Post('register') @HttpCode(200) register(@Body() d:RegisterDto){return this.auth.register(d);}
  @Post('verify-email') @HttpCode(200) verify(@Body() d:OtpDto){return this.auth.consume(d.correo,d.codigo,'VERIFICAR_CORREO');}
  @Post('resend') @HttpCode(200) resend(@Body() d:EmailDto){return this.auth.requestCode(d.correo,'VERIFICAR_CORREO');}
  @Post('forgot-password') @HttpCode(200) forgot(@Body() d:EmailDto){return this.auth.requestCode(d.correo,'RECUPERAR_CONTRASENA');}
  @Post('reset-password') @HttpCode(200) reset(@Body() d:ResetDto){return this.auth.consume(d.correo,d.codigo,'RECUPERAR_CONTRASENA',d.contrasena);}
  @Post('login') @HttpCode(200) login(@Body() d:LoginDto){return this.auth.login(d);}
  @Post('refresh') @HttpCode(200) refresh(@Body() d:RefreshDto){return this.auth.refresh(d.refreshToken);}
  @Get('me') async me(@Headers('authorization') h:string){return this.auth.me(await this.auth.authenticate(this.token(h),true));}
  @Get('sessions') async sessions(@Headers('authorization') h:string){return this.auth.sessions(await this.auth.authenticate(this.token(h)));}
  @Post('logout') @HttpCode(200) async logout(@Headers('authorization') h:string){const p=await this.auth.authenticate(this.token(h),true);return this.auth.revoke(p,p.sessionId);}
  @Post('sessions/revoke') @HttpCode(200) async revoke(@Headers('authorization') h:string,@Body() d:RevokeDto){return this.auth.revoke(await this.auth.authenticate(this.token(h)),d.id);}
  @Post('change-password') @HttpCode(200) async change(@Headers('authorization') h:string,@Body() d:ChangeDto){return this.auth.change(await this.auth.authenticate(this.token(h)),d.actual,d.nueva);}
  @Post('totp/enroll') @HttpCode(200) async enroll(@Headers('authorization') h:string){return this.auth.enroll(await this.auth.authenticate(this.token(h),true));}
  @Post('totp/confirm') @HttpCode(200) async confirm(@Headers('authorization') h:string,@Body() d:TotpDto){return this.auth.confirmFactor(await this.auth.authenticate(this.token(h),true),d.codigo);}
}
