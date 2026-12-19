import { Injectable, UnauthorizedException } from '@nestjs/common';
import { opaque } from './crypto';
@Injectable()
export class GoogleChallengeService {
  private challenges=new Map<string,number>();
  issue(){
    const now=Date.now();
    for(const [k,v] of this.challenges)if(v<=now)this.challenges.delete(k);
    if(this.challenges.size>=1000)throw new UnauthorizedException('Intente nuevamente');
    const nonce=opaque();this.challenges.set(nonce,now+300000);return {nonce};
  }
  consume(nonce:string){
    const expiry=this.challenges.get(nonce);this.challenges.delete(nonce);
    if(!expiry||expiry<=Date.now())throw new UnauthorizedException('Solicitud Google expirada');
  }
}
