import { CanActivate, ExecutionContext, Injectable, HttpException, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
@Injectable()
export class LocalAuthRateGuard implements CanActivate {
  // Single-process development guard. Use distributed rate limits at production.
  private windows=new Map<string,{count:number;end:number}>();
  canActivate(ctx:ExecutionContext){
    const req=ctx.switchToHttp().getRequest<Request>(), now=Date.now();
    for(const [k,v] of this.windows)if(v.end<=now)this.windows.delete(k);
    const email=typeof req.body?.correo==='string'?req.body.correo.trim().toLowerCase().slice(0,254):'';
    const ip=req.socket.remoteAddress??'local';
    const keys=[['ip:'+ip,120],['route:'+ip+':'+req.path,30],...(email?[['email:'+email+':'+req.path,10]]:[])] as [string,number][];
    if(this.windows.size>10000)throw new HttpException('Demasiadas solicitudes',HttpStatus.TOO_MANY_REQUESTS);
    for(const [k,max] of keys){const v=this.windows.get(k);if(v&&v.count>=max)throw new HttpException('Demasiadas solicitudes',HttpStatus.TOO_MANY_REQUESTS);}
    for(const [k] of keys){const v=this.windows.get(k);this.windows.set(k,v?{...v,count:v.count+1}:{count:1,end:now+60000});}
    return true;
  }
}
