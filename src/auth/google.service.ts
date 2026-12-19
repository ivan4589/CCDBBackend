import { Injectable, UnauthorizedException, ServiceUnavailableException } from '@nestjs/common';
import { createPublicKey, verify } from 'node:crypto';
import { equal } from './crypto';

type Jwk={kid?:string;kty?:string;use?:string;alg?:string;n?:string;e?:string};
@Injectable()
export class GoogleService {
  // ID token obtained by Google Identity Services. Client must use a one-time nonce
  // from /auth/google/challenge; backend consumes it before accepting a token.
  async validate(token:string,nonce:string){
    const clientId=process.env.GOOGLE_CLIENT_ID;
    if(!clientId)throw new ServiceUnavailableException('Google OAuth no configurado');
    try{
      const [head,body,sig,...rest]=token.split('.');
      if(!head||!body||!sig||rest.length||token.length>8192)throw new Error();
      const h=JSON.parse(Buffer.from(head,'base64url').toString());
      const p=JSON.parse(Buffer.from(body,'base64url').toString());
      if(h.alg!=='RS256'||typeof h.kid!=='string')throw new Error();
      const r=await fetch('https://www.googleapis.com/oauth2/v3/certs',{signal:AbortSignal.timeout(5000),redirect:'error'});
      if(!r.ok)throw new Error();
      const {keys}=await r.json() as {keys:Jwk[]};
      const k=keys.find(x=>x.kid===h.kid&&x.kty==='RSA'&&x.use==='sig'&&x.alg==='RS256');
      if(!k?.n||!k.e)throw new Error();
      const pub=createPublicKey({key:{kty:'RSA',n:k.n,e:k.e},format:'jwk'});
      if(!verify('RSA-SHA256',Buffer.from(head+'.'+body),pub,Buffer.from(sig,'base64url')))throw new Error();
      const t=Math.floor(Date.now()/1000);
      if(!['accounts.google.com','https://accounts.google.com'].includes(p.iss)||p.aud!==clientId||(p.azp!==undefined&&p.azp!==clientId)||!Number.isInteger(p.exp)||p.exp<=t||!Number.isInteger(p.iat)||p.iat>t+60||p.iat<t-600||p.email_verified!==true||typeof p.email!=='string'||p.email.length>254||typeof p.sub!=='string'||!p.sub||p.sub.length>255||typeof p.nonce!=='string'||!equal(p.nonce,nonce))throw new Error();
      return {subject:p.sub as string,email:p.email as string};
    }catch{throw new UnauthorizedException('Identidad Google no válida');}
  }
}
