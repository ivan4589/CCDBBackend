import { Injectable, ForbiddenException, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma, Permiso } from '../generated/prisma/client';
import { DatabaseService } from '../infrastructure/database.service';
import type { Principal } from '../auth/auth.service';
import { allows, resourceBound, protectedRoleCodes, delegationBlocked, within, type Context, type Grant } from './policy';
import type { RoleDto, EditRoleDto, PermissionDto, GrantDto } from './dto';
type Tx=Prisma.TransactionClient;
const deny=()=>new ForbiddenException('Operación no autorizada');
const active=(at:Date)=>({revocado_en:null,desde:{lte:at},OR:[{hasta:null},{hasta:{gt:at}}]});
@Injectable()
export class RbacService {
  constructor(private db:DatabaseService){}
  private async snapshot(t:Tx,p:Principal){
    const at=new Date();
    const user=await t.usuario.findUnique({where:{id:p.user.id}});
    const session=await t.sesionUsuario.findUnique({where:{id:p.sessionId}});
    if(p.limited||!user||user.estado!=='ACTIVO'||!user.correo_verificado_en||!session||session.usuario_id!==user.id||session.revocado_en||session.expira_en<=at)throw deny();
    const mfa=!!session.mfa_verificado_en;
    const [roles,individual,cargo,units,access]=await Promise.all([
      t.usuarioRol.findMany({where:{usuario_id:user.id,...active(at),rel_rol_id:{activo:true}},include:{rel_rol_id:{include:{back_rol_permiso_rol_id:{include:{rel_permiso_id:true}}}}}}),
      t.usuarioPermiso.findMany({where:{usuario_id:user.id,...active(at),rel_permiso_id:{activo:true}},include:{rel_permiso_id:true}}),
      t.asignacionCargo.findFirst({where:{persona_id:user.persona_id,...active(at),rel_cargo_id:{codigo:'DIRECTOR',activo:true},rel_unidad_id:{codigo:'DIR',activo:true}}}),
      t.unidadOrganizacional.findMany({select:{id:true,padre_id:true,activo:true}}),
      t.accesoInstitucional.findMany({where:{usuario_id:user.id,...active(at),rel_institucion_id:{activo:true}}})
    ]);
    const director=!!cargo;
    const institutions=new Set(access.map(a=>a.institucion_id));
    const grants:Grant[]=[];
    const add=(permission:Permiso,scope:Grant['scope'],unitId?:string|null,institutionId?:string|null)=>{
      if(permission.activo)grants.push({code:permission.codigo,scope,unitId,institutionId,direction:permission.requiere_direccion,sensitive:permission.sensible});
    };
    for(const r of roles)for(const link of r.rel_rol_id.back_rol_permiso_rol_id){
      const perm=link.rel_permiso_id;
      // Global role can contain self permissions; contextual roles cannot become global.
      if(perm.alcance==='PROPIO')add(perm,'PROPIO');
      else if(r.alcance===perm.alcance)add(perm,r.alcance,r.unidad_id,r.institucion_id);
    }
    for(const i of individual)add(i.rel_permiso_id,i.alcance,i.unidad_id,i.institucion_id);
    // Direction is a cargo, not a synonym for superadministrator.
    if(director)for(const permission of await t.permiso.findMany({where:{requiere_direccion:true,activo:true,alcance:'GLOBAL'}}))add(permission,'GLOBAL');
    return {grants,units,institutions,director,mfa,user,roles:roles.map(r=>r.rel_rol_id.codigo)};
  }
  private permits(s:Awaited<ReturnType<RbacService['snapshot']>>,code:string,ctx:Context={}){
    return s.grants.some(g=>g.code===code&&allows(g,ctx,s.user.id,s.director,s.mfa,s.units,s.institutions));
  }
  // Call only with context derived from a resource loaded on the server, never from raw client IDs.
  async require(p:Principal,code:string,ctx:Context={}){
    const db=await this.db.getClient();const s=await this.snapshot(db,p);
    if(resourceBound.has(code)||!this.permits(s,code,ctx))throw deny();
  }
  async requireInTransaction(t:Tx,p:Principal,code:string,ctx:Context={}){
    const s=await this.snapshot(t,p);
    if(resourceBound.has(code)||!this.permits(s,code,ctx))throw deny();
  }
  // Preliminary eligibility ONLY. Owning clinical/report module must independently verify assignment,
  // accreditation, consent, publication status and resource ownership before disclosing anything.
  async eligibleForResource(p:Principal,code:string,ctx:Context){
    const db=await this.db.getClient();const s=await this.snapshot(db,p);
    return this.permits(s,code,ctx);
  }
  async effective(p:Principal){
    const db=await this.db.getClient(),s=await this.snapshot(db,p);
    const grants=s.grants.filter(g=>(!g.direction||s.director&&s.mfa)&&(!g.sensitive||s.mfa)&&
      (g.scope!=='AREA'||!!g.unitId&&within(s.units,g.unitId,g.unitId))&&
      (g.scope!=='INSTITUCION'||!!g.institutionId&&s.institutions.has(g.institutionId)));
    return {roles:[...new Set(s.roles)],director:s.director,permisos:grants.map(g=>({...g,requiereValidacionRecurso:resourceBound.has(g.code)}))};
  }
  private async write<T>(p:Principal,action:string,fn:(t:Tx,s:Awaited<ReturnType<RbacService['snapshot']>>)=>Promise<T>):Promise<T>{
    const db=await this.db.getClient();
    try{return await db.$transaction(async t=>{
      await t.$queryRaw`SELECT pg_advisory_xact_lock(12004)::text`;
      await t.$queryRaw`SELECT id FROM usuario WHERE id=CAST(${p.user.id} AS uuid) FOR UPDATE`;
      const s=await this.snapshot(t,p);if(!s.mfa)throw deny();
      return fn(t,s);
    },{timeout:15000});}catch(e){
      if(e instanceof ForbiddenException){await db.auditoria.create({data:{actor_id:p.user.id,accion:action,recurso:'rbac',resultado:'DENIED'}});}
      if((e as {code?:string}).code==='P2002')throw new ConflictException('Registro o asignación duplicada');
      throw e;
    }
  }
  private assert(s:Awaited<ReturnType<RbacService['snapshot']>>,code:string){if(!this.permits(s,code))throw deny();}
  private async audit(t:Tx,p:Principal,action:string,id:string,meta:Prisma.InputJsonObject={}){
    await t.auditoria.create({data:{actor_id:p.user.id,accion:action,recurso:'rbac',recurso_id:id,resultado:'OK',metadatos:meta}});
  }
  async roles(p:Principal){await this.require(p,'roles.manage');const db=await this.db.getClient();return db.rol.findMany({orderBy:{codigo:'asc'},include:{back_rol_permiso_rol_id:{include:{rel_permiso_id:true}}}});}
  async permissions(p:Principal){await this.require(p,'permissions.manage');const db=await this.db.getClient();return db.permiso.findMany({orderBy:{codigo:'asc'}});}
  async assignments(p:Principal,id:string){await this.require(p,'users.manage');const db=await this.db.getClient();return {roles:await db.usuarioRol.findMany({where:{usuario_id:id},include:{rel_rol_id:true},orderBy:{creado_en:'desc'}}),permisos:await db.usuarioPermiso.findMany({where:{usuario_id:id},include:{rel_permiso_id:true},orderBy:{creado_en:'desc'}})};}
  async createRole(p:Principal,d:RoleDto){return this.write(p,'rbac.role.create',async(t,s)=>{this.assert(s,'roles.manage');const row=await t.rol.create({data:{codigo:d.codigo,nombre:d.nombre.trim(),descripcion:d.descripcion}});await this.audit(t,p,'rbac.role.create',row.id);return row;});}
  async editRole(p:Principal,id:string,d:EditRoleDto){return this.write(p,'rbac.role.edit',async(t,s)=>{
    this.assert(s,'roles.manage');const role=await t.rol.findUnique({where:{id}});if(!role)throw new NotFoundException();if(role.protegido||protectedRoleCodes.has(role.codigo))throw deny();
    // Reactivation or changes to a role in use require a separate review, not an indirect privilege grant.
    if(await t.usuarioRol.count({where:{rol_id:id,revocado_en:null,OR:[{hasta:null},{hasta:{gt:new Date()}}]}}))throw new ConflictException('Revocar asignaciones vigentes antes de editar el rol');
    const row=await t.rol.update({where:{id},data:{nombre:d.nombre?.trim(),descripcion:d.descripcion,activo:d.activo}});await this.audit(t,p,'rbac.role.edit',id);return row;
  });}
  async createPermission(p:Principal,d:PermissionDto){return this.write(p,'rbac.permission.create',async(t,s)=>{
    this.assert(s,'permissions.manage');
    // Reserved namespaces belong to code-defined capabilities; custom entries cannot authorize existing endpoints.
    if(!d.codigo.startsWith('custom.'))throw new BadRequestException('Código personalizado debe comenzar con custom.');
    const row=await t.permiso.create({data:{...d}});await this.audit(t,p,'rbac.permission.create',row.id);return row;
  });}
  private delegable(s:Awaited<ReturnType<RbacService['snapshot']>>,perm:Permiso,ctx:Context,forRole=false){
    if(!perm.activo||perm.requiere_direccion||perm.sensible||delegationBlocked.has(perm.codigo))return false;
    if(forRole&&perm.alcance!=='PROPIO'&&perm.alcance!=='GLOBAL')return false;
    // Catalog-only custom capabilities do not map to implemented endpoints.
    return perm.codigo.startsWith('custom.')||this.permits(s,perm.codigo,perm.alcance==='PROPIO'?{ownerId:s.user.id}:ctx);
  }
  async rolePermission(p:Principal,id:string,permId:string,enabled:boolean){return this.write(p,'rbac.role.permission',async(t,s)=>{
    this.assert(s,'roles.manage');this.assert(s,'permissions.manage');
    const [role,perm]=await Promise.all([t.rol.findUnique({where:{id}}),t.permiso.findUnique({where:{id:permId}})]);
    if(!role||!perm)throw new NotFoundException();
    if(role.protegido||protectedRoleCodes.has(role.codigo)||!this.delegable(s,perm,{},true))throw deny();
    if(await t.usuarioRol.count({where:{rol_id:id,revocado_en:null,OR:[{hasta:null},{hasta:{gt:new Date()}}]}}))throw new ConflictException('Revocar asignaciones vigentes antes de modificar permisos del rol');
    if(enabled){if(!await t.rolPermiso.findFirst({where:{rol_id:id,permiso_id:permId}}))await t.rolPermiso.create({data:{rol_id:id,permiso_id:permId}});}
    else await t.rolPermiso.deleteMany({where:{rol_id:id,permiso_id:permId}});
    await this.audit(t,p,'rbac.role.permission',id,{permisoId:permId,habilitado:enabled});return {ok:true};
  });}
  private async scope(t:Tx,s:Awaited<ReturnType<RbacService['snapshot']>>,d:GrantDto){
    if(d.usuarioId===s.user.id)throw deny();
    if(!d.motivo.trim())throw new BadRequestException('Motivo obligatorio');
    const target=await t.usuario.findUnique({where:{id:d.usuarioId}});if(!target||target.estado!=='ACTIVO')throw new BadRequestException('Usuario destino debe estar activo');
    if((d.alcance==='AREA')!==!!d.unidadId||(d.alcance==='INSTITUCION')!==!!d.institucionId)throw new BadRequestException('Alcance incompatible');
    if(d.unidadId&&!within(s.units,d.unidadId,d.unidadId))throw new BadRequestException('Unidad no activa');
    if(d.institucionId&&!await t.accesoInstitucional.findFirst({where:{usuario_id:d.usuarioId,institucion_id:d.institucionId,...active(new Date()),rel_institucion_id:{activo:true}}}))throw new BadRequestException('Vínculo institucional vigente requerido');
    const desde=new Date(),hasta=d.hasta?new Date(d.hasta):null;
    if(hasta&&(!Number.isFinite(hasta.getTime())||hasta<=desde))throw new BadRequestException('Vigencia inválida');
    return {usuario_id:d.usuarioId,alcance:d.alcance,unidad_id:d.unidadId??null,institucion_id:d.institucionId??null,desde,hasta,motivo:d.motivo.trim()};
  }
  private async grant(t:Tx,p:Principal,s:Awaited<ReturnType<RbacService['snapshot']>>,d:GrantDto,kind:'role'|'permission'){
    this.assert(s,'users.manage');
    const common=await this.scope(t,s,d);
    const ctx={unitId:d.unidadId,institutionId:d.institucionId,ownerId:s.user.id};
    if(kind==='role'){
      this.assert(s,'roles.elevated.grant');
      const role=await t.rol.findUnique({where:{id:d.elementoId},include:{back_rol_permiso_rol_id:{include:{rel_permiso_id:true}}}});if(!role?.activo)throw new BadRequestException('Rol no activo');
      if(role.codigo==='ADMIN'&&!this.permits(s,'roles.manage'))throw deny();
      if(['SUPER_ADMIN','VOLUNTEER','INSTITUTION_REP'].includes(role.codigo))throw deny(); // initial bootstrap only; succession is a separate controlled procedure.
      if(role.codigo==='INSTITUTION_REP'){this.assert(s,'institutions.representatives.grant');if(d.alcance!=='INSTITUCION')throw deny();}
      else if(role.codigo==='AREA_MANAGER'){this.assert(s,'areas.cross.grant');if(d.alcance!=='AREA')throw deny();}
      else if(role.codigo==='ADMIN'){if(d.alcance!=='GLOBAL')throw deny();}
      else if(['VOLUNTEER','EXTERNAL_USER'].includes(role.codigo)){if(d.alcance!=='PROPIO')throw deny();if(role.codigo==='VOLUNTEER')this.assert(s,'membership.change');}
      else if(role.back_rol_permiso_rol_id.some(l=>!this.delegable(s,l.rel_permiso_id,ctx)||!['PROPIO',d.alcance].includes(l.rel_permiso_id.alcance)))throw deny();
      if(await t.usuarioRol.count({where:{usuario_id:d.usuarioId,rol_id:role.id,alcance:d.alcance,unidad_id:common.unidad_id,institucion_id:common.institucion_id,revocado_en:null,OR:[{hasta:null},{hasta:{gt:common.desde}}]}}))throw new ConflictException('Asignación vigente duplicada');
      const row=await t.usuarioRol.create({data:{...common,rol_id:role.id,origen:'ADMINISTRATIVO',asignado_por_id:p.user.id}});
      await this.audit(t,p,'rbac.role.grant',row.id,{usuarioId:d.usuarioId,rolId:role.id,motivo:common.motivo});return row;
    }
    this.assert(s,'permissions.manage');
    const perm=await t.permiso.findUnique({where:{id:d.elementoId}});if(!perm||perm.alcance!==d.alcance||!this.delegable(s,perm,ctx))throw deny();
    if(await t.usuarioPermiso.count({where:{usuario_id:d.usuarioId,permiso_id:perm.id,alcance:d.alcance,unidad_id:common.unidad_id,institucion_id:common.institucion_id,revocado_en:null,OR:[{hasta:null},{hasta:{gt:common.desde}}]}}))throw new ConflictException('Asignación vigente duplicada');
    const row=await t.usuarioPermiso.create({data:{...common,permiso_id:perm.id,autorizado_por_id:p.user.id}});
    await this.audit(t,p,'rbac.permission.grant',row.id,{usuarioId:d.usuarioId,permisoId:perm.id,motivo:common.motivo});return row;
  }
  async grantOne(p:Principal,d:GrantDto,kind:'role'|'permission'){return this.write(p,'rbac.grant', (t,s)=>this.grant(t,p,s,d,kind));}
  async bulk(p:Principal,items:GrantDto[],kind:'role'|'permission'){return this.write(p,'rbac.bulk',async(t,s)=>{this.assert(s,'admission.bulk');const rows:unknown[]=[];for(const d of items)rows.push(await this.grant(t,p,s,d,kind));return {total:rows.length,asignaciones:rows};});}
  async revoke(p:Principal,id:string,kind:'role'|'permission',reason:string){return this.write(p,'rbac.revoke',async(t,s)=>{
    this.assert(s,'users.manage');if(!reason.trim())throw new BadRequestException('Motivo obligatorio');
    const at=new Date();
    if(kind==='role'){
      this.assert(s,'roles.elevated.grant');
      const row=await t.usuarioRol.findUnique({where:{id},include:{rel_rol_id:true}});if(!row)throw new NotFoundException();
      if(row.usuario_id===p.user.id||['SUPER_ADMIN','VOLUNTEER','INSTITUTION_REP'].includes(row.rel_rol_id.codigo)||row.origen==='VINCULACION'||row.origen==='INSTITUCIONAL')throw deny();
      if(row.rel_rol_id.codigo==='VOLUNTEER')this.assert(s,'membership.change');
      if(row.rel_rol_id.codigo==='INSTITUTION_REP')this.assert(s,'institutions.representatives.grant');
      if(row.rel_rol_id.codigo==='AREA_MANAGER')this.assert(s,'areas.cross.grant');
      if(row.rel_rol_id.codigo==='ADMIN')this.assert(s,'roles.manage');
      if(row.desde>at)throw new ConflictException('Asignación futura requiere revisión');
      if(!row.revocado_en)await t.usuarioRol.update({where:{id},data:{revocado_en:at}});
    }else{
      this.assert(s,'permissions.manage');const row=await t.usuarioPermiso.findUnique({where:{id},include:{rel_permiso_id:true}});if(!row)throw new NotFoundException();
      if(row.usuario_id===p.user.id||!this.delegable(s,row.rel_permiso_id,{unitId:row.unidad_id??undefined,institutionId:row.institucion_id??undefined}))throw deny();
      if(row.desde>at)throw new ConflictException('Asignación futura requiere revisión');
      if(!row.revocado_en)await t.usuarioPermiso.update({where:{id},data:{revocado_en:at}});
    }
    await this.audit(t,p,'rbac.'+kind+'.revoke',id,{motivo:reason});return {ok:true};
  });}
}
