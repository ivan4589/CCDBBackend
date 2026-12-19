import { createHmac, randomBytes, randomInt, timingSafeEqual, createCipheriv, createDecipheriv } from 'node:crypto';
export function key(name: string): Buffer {
  const value = process.env[name] ?? '';
  if (!/^[a-f0-9]{64}$/i.test(value)) throw new Error('Configurar ' + name + ' con 32 bytes aleatorios en hexadecimal');
  return Buffer.from(value, 'hex');
}
export function digest(purpose: string, value: string): string {
  return createHmac('sha256', key('AUTH_DIGEST_KEY')).update(purpose + ':' + value).digest('hex');
}
export function equal(a: string, b: string): boolean {
  const x=Buffer.from(a), y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
}
export const opaque = () => randomBytes(32).toString('base64url');
export const otp = () => String(randomInt(0,1000000)).padStart(6,'0');
export function seal(secret: Buffer, user: string): Buffer {
  const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key('AUTH_TOTP_KEY'),iv);
  cipher.setAAD(Buffer.from(user));
  return Buffer.concat([iv,cipher.update(secret),cipher.final(),cipher.getAuthTag()]);
}
export function unseal(data: Uint8Array,user: string): Buffer {
  const b=Buffer.from(data), cipher=createDecipheriv('aes-256-gcm',key('AUTH_TOTP_KEY'),b.subarray(0,12));
  cipher.setAAD(Buffer.from(user)); cipher.setAuthTag(b.subarray(-16));
  return Buffer.concat([cipher.update(b.subarray(12,-16)),cipher.final()]);
}
export function base32(bytes: Buffer): string {
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits=0,value=0,out='';
  for(const b of bytes){value=(value<<8)|b;bits+=8;while(bits>=5){out+=alphabet[(value>>>(bits-5))&31];bits-=5;}}
  if(bits)out+=alphabet[(value<<(5-bits))&31];
  return out;
}
export function totpAt(secret: Buffer, step: bigint): string {
  const b=Buffer.alloc(8);b.writeBigUInt64BE(step);
  const mac=createHmac('sha1',secret).update(b).digest(), offset=mac[mac.length-1]&15;
  return String((mac.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');
}
export function matchTotp(secret: Buffer, code: string, last: bigint|null, now=Date.now()): bigint|null {
  const step=BigInt(Math.floor(now/30000));
  for(const delta of [0n,-1n,1n]){const s=step+delta;if(s>=0n&&(last===null||s>last)&&equal(totpAt(secret,s),code))return s;}
  return null;
}
