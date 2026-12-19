import { age,birth,expiry,modalities,pdfBytes } from './rules';
describe('member rules',()=>{
 it('uses La Paz calendar for minimum age',()=>{const d=new Date('2013-12-19T00:00:00Z');expect(age(d,new Date('2026-12-19T02:00:00Z'))).toBe(12);expect(age(d,new Date('2026-12-19T04:00:00Z'))).toBe(13);});
 it('rejects impossible birth date',()=>expect(()=>birth('2000-02-30')).toThrow());
 it('rejects future birth',()=>expect(()=>birth('2099-01-01')).toThrow());
 it('rejects expired assignments',()=>expect(()=>expiry('2000-01-01T00:00:00Z')).toThrow());
 it('preserves distinct membership groups',()=>expect(new Set(Object.values(modalities)).size).toBe(3));
 it('rejects non PDF bytes',()=>expect(()=>pdfBytes(Buffer.from('not a PDF').toString('base64'))).toThrow());
});
