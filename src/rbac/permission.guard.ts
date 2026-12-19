import { CanActivate, ExecutionContext, Injectable, SetMetadata, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthRequest } from '../auth/auth-guard';
import { RbacService } from './rbac.service';
import type { Context } from './policy';
const KEY='ccdb:required-permission';
export const RequirePermission=(code:string)=>SetMetadata(KEY,code);
// Populate authorizationContext only after loading the relevant resource on the server.
// Never populate it from a raw body, query or route parameter without resolving ownership.
export type ContextRequest=AuthRequest&{authorizationContext?:Context};
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private reflector:Reflector,private rbac:RbacService){}
  async canActivate(context:ExecutionContext){
    const code=this.reflector.getAllAndOverride<string>(KEY,[context.getHandler(),context.getClass()]);
    const req=context.switchToHttp().getRequest<ContextRequest>();
    if(!code||!req.principal)throw new ForbiddenException();
    await this.rbac.require(req.principal,code,req.authorizationContext??{});
    return true;
  }
}
