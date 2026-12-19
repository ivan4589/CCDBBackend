import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService, type Principal } from './auth.service';
export type AuthRequest=Request & { principal?:Principal };
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private auth:AuthService){}
  async canActivate(ctx:ExecutionContext){
    const req=ctx.switchToHttp().getRequest<AuthRequest>();
    const header=req.headers.authorization;
    if(!header?.startsWith('Bearer '))throw new UnauthorizedException();
    req.principal=await this.auth.authenticate(header.slice(7));
    return true;
  }
}
