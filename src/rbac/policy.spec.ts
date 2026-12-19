import { allows,within,resourceBound, type Grant, type Unit } from './policy';
describe('RBAC scope policy',()=>{
  const units:Unit[]=[{id:'a',padre_id:null,activo:true},{id:'a1',padre_id:'a',activo:true},{id:'b',padre_id:null,activo:true},{id:'inactive',padre_id:'a',activo:false}];
  const institutions=new Set(['school-a']);
  const grant=(scope:Grant['scope'],extra:Partial<Grant>={}):Grant=>({code:'test',scope,direction:false,sensitive:false,...extra});
  it('global does not imply direction',()=>expect(allows(grant('GLOBAL',{direction:true}),{},'u',false,true,units,institutions)).toBe(false));
  it('director requires MFA',()=>expect(allows(grant('GLOBAL',{direction:true}),{},'u',true,false,units,institutions)).toBe(false));
  it('director with MFA passes direction gate',()=>expect(allows(grant('GLOBAL',{direction:true}),{},'u',true,true,units,institutions)).toBe(true));
  it('own permission requires matching owner',()=>{expect(allows(grant('PROPIO'),{ownerId:'u'},'u',false,false,units,institutions)).toBe(true);expect(allows(grant('PROPIO'),{ownerId:'x'},'u',false,false,units,institutions)).toBe(false);});
  it('area includes active descendants only',()=>{expect(within(units,'a','a1')).toBe(true);expect(within(units,'a','b')).toBe(false);expect(within(units,'a','inactive')).toBe(false);});
  it('denies missing context',()=>expect(allows(grant('AREA',{unitId:'a'}),{},'u',false,true,units,institutions)).toBe(false));
  it('institution requires exact active link',()=>{const g=grant('INSTITUCION',{institutionId:'school-a'});expect(allows(g,{institutionId:'school-a'},'u',false,true,units,institutions)).toBe(true);expect(allows(g,{institutionId:'school-b'},'u',false,true,units,institutions)).toBe(false);expect(allows(g,{institutionId:'school-a'},'u',false,true,units,new Set())).toBe(false);});
  it('sensitive requires MFA',()=>expect(allows(grant('GLOBAL',{sensitive:true}),{},'u',false,false,units,institutions)).toBe(false));
  it('clinical and reports need additional checks',()=>expect(resourceBound.has('reports.shared.read')&&resourceBound.has('clinical.notes.read')).toBe(true));
  it('rejects cycles and inactive ancestors',()=>{expect(within([{id:'a',padre_id:'b',activo:true},{id:'b',padre_id:'a',activo:true}],'a','b')).toBe(false);expect(within([{id:'a',padre_id:null,activo:false},{id:'b',padre_id:'a',activo:true}],'b','b')).toBe(false);});
});
