import { GoogleChallengeService } from './google-challenge.service';
describe('Google challenge',()=>{it('is single use',()=>{const s=new GoogleChallengeService();const {nonce}=s.issue();expect(()=>s.consume(nonce)).not.toThrow();expect(()=>s.consume(nonce)).toThrow();});});
