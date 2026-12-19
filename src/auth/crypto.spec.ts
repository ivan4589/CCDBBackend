import { base32,totpAt,matchTotp,seal,unseal,digest } from './crypto';
describe('auth cryptography',()=>{
  it('matches RFC 6238 SHA1 vector (six digits)',()=>{const s=Buffer.from('12345678901234567890');expect(totpAt(s,1n)).toBe('287082');expect(matchTotp(s,'287082',null,59000)).toBe(1n);expect(matchTotp(s,'287082',1n,59000)).toBeNull();});
  it('encodes base32',()=>expect(base32(Buffer.from('foo'))).toBe('MZXW6'));
  it('authenticates encrypted secrets and separates OTP digests',()=>{
    const old=process.env.AUTH_TOTP_KEY, d=process.env.AUTH_DIGEST_KEY;
    try{process.env.AUTH_TOTP_KEY='ab'.repeat(32);process.env.AUTH_DIGEST_KEY='cd'.repeat(32);
      const v=seal(Buffer.from('test'),'user');expect(unseal(v,'user').toString()).toBe('test');expect(()=>unseal(v,'other')).toThrow();
      expect(digest('otp','123456')).not.toBe(digest('refresh','123456'));
    }finally{if(old===undefined)delete process.env.AUTH_TOTP_KEY;else process.env.AUTH_TOTP_KEY=old;if(d===undefined)delete process.env.AUTH_DIGEST_KEY;else process.env.AUTH_DIGEST_KEY=d;}
  });
});
