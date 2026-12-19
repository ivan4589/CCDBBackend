export type Scope='GLOBAL'|'AREA'|'INSTITUCION'|'PROPIO';
export type Context={unitId?:string;institutionId?:string;ownerId?:string};
export type Grant={code:string;scope:Scope;unitId?:string|null;institutionId?:string|null;direction:boolean;sensitive:boolean};
export type Unit={id:string;padre_id:string|null;activo:boolean};
export function within(units:Unit[],ancestor:string,target:string):boolean {
  const map=new Map(units.map(u=>[u.id,u]));const seen=new Set<string>();
  let id:string|null=target;let found=false;
  while(id){if(seen.has(id))return false;seen.add(id);const u:Unit|undefined=map.get(id);if(!u?.activo)return false;if(id===ancestor)found=true;id=u.padre_id;}
  return found;
}
export function allows(g:Grant,ctx:Context,user:string,director:boolean,mfa:boolean,units:Unit[],institutions:Set<string>):boolean {
  if(g.direction&&(!director||!mfa))return false;
  if(g.sensitive&&!mfa)return false;
  switch(g.scope){
    case 'GLOBAL':return true;
    case 'PROPIO':return ctx.ownerId===user;
    case 'AREA':return !!g.unitId&&!!ctx.unitId&&within(units,g.unitId,ctx.unitId);
    case 'INSTITUCION':return !!g.institutionId&&ctx.institutionId===g.institutionId&&institutions.has(g.institutionId);
    default:return false;
  }
}
// Clinical and shared reports need a resource-level decision in their owning module.
export const resourceBound=new Set(['clinical.notes.read','professional.supervise','reports.shared.read']);
export const protectedRoleCodes=new Set(['SUPER_ADMIN','ADMIN','AREA_MANAGER','VOLUNTEER','EXTERNAL_USER','INSTITUTION_REP']);
export const delegationBlocked=new Set(['roles.manage','permissions.manage','roles.elevated.grant','users.manage','users.create','users.reset.request','areas.cross.grant','audit.read','units.manage','responsibilities.manage.global']);
