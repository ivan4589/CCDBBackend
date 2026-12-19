import { Injectable, BadRequestException, ForbiddenException, NotFoundException, ConflictException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';
import { DatabaseService } from '../infrastructure/database.service';
import { RbacService } from '../rbac/rbac.service';
import { AuthService, type Principal } from '../auth/auth.service';
import { active,age,birth,expiry,modalities } from './rules';
import type { PageDto,ProfileDto,CreateUserDto,StatusDto,SecurityDto,CatalogDto,CatalogEditDto,UnitDto,UnitEditDto,AssignmentDto,CargoAssignmentDto,MembershipDto,InstitutionDto,RepresentativeDto,FormationDto,AccreditationDto,ReviewDto,EmergencyDto,TutorDto,AvalDto } from './dto';
type Tx=Prisma.TransactionClient;
const denied=()=>new ForbiddenException('Operación no autorizada');
const missing=()=>new NotFoundException('Registro no encontrado');
const userSelect={id:true,correo:true,estado:true,persona_id:true,expediente_completo:true,correo_verificado_en:true,creado_en:true,rel_persona_id:{select:{id:true,nombres:true,apellidos:true,celular:true}}} as const;
@Injectable()
export class MembersService {
 constructor(private db:DatabaseService,private rbac:RbacService,private auth:AuthService){}
 private async write<T>(p:Principal,code:string,action:string,fn:(t:Tx)=>Promise<T>,ctx:{ownerId?:string;unitId?:string}={}):Promise<T>{
  const db=await this.db.getClient();
  try{return await db.$transaction(async t=>{
   await t.$queryRaw`SELECT pg_advisory_xact_lock(12004)::text`;
   await this.rbac.requireInTransaction(t,p,code,ctx);
   const s=await t.sesionUsuario.findUnique({where:{id:p.sessionId}});
   if(!ctx.ownerId&&!s?.mfa_verificado_en)throw denied();
   const out=await fn(t);
   await t.auditoria.create({data:{actor_id:p.user.id,accion:action,recurso:'members',resultado:'OK'}});
   return out;
  },{timeout:15000});}catch(e){
   if((e as {code?:string}).code==='P2002')throw new ConflictException('Registro duplicado');
   if(e instanceof ForbiddenException)await db.auditoria.create({data:{actor_id:p.user.id,accion:action,recurso:'members',resultado:'DENIED'}});
   throw e;
  }
 }
 private async target(t:Tx,id:string){const u=await t.usuario.findUnique({where:{id},include:{rel_persona_id:true}});if(!u)throw missing();return u;}
 private async protectedTarget(t:Tx,p:Principal,id:string){
  const u=await this.target(t,id);if(id===p.user.id)throw denied();
  if(await t.usuarioRol.findFirst({where:{usuario_id:id,...active(),rel_rol_id:{codigo:'SUPER_ADMIN',activo:true}}}))throw denied();
  if(await t.asignacionCargo.findFirst({where:{persona_id:u.persona_id,...active(),rel_cargo_id:{codigo:'DIRECTOR',activo:true}}}))throw denied();
  return u;
 }
 private async readMembers(p:Principal){
  try{await this.rbac.require(p,'members.read.global');}
  catch(e){if(!(e instanceof ForbiddenException))throw e;await this.rbac.require(p,'admission.approve');}
 }
 async list(p:Principal,q:PageDto){
  await this.readMembers(p);const db=await this.db.getClient();
  const where:Prisma.UsuarioWhereInput={estado:q.estado,...(q.buscar?{OR:[{correo:{contains:q.buscar,mode:'insensitive'}},{rel_persona_id:{nombres:{contains:q.buscar,mode:'insensitive'}}},{rel_persona_id:{apellidos:{contains:q.buscar,mode:'insensitive'}}}]}:{})};
  const [total,items]=await Promise.all([db.usuario.count({where}),db.usuario.findMany({where,select:userSelect,skip:(q.pagina-1)*q.limite,take:q.limite,orderBy:{creado_en:'desc'}})]);
  return {total,pagina:q.pagina,limite:q.limite,items};
 }
 async areaMembers(p:Principal,unitId:string,q:PageDto){
  await this.rbac.require(p,'members.read.area',{unitId});const db=await this.db.getClient();
  const where:Prisma.UsuarioWhereInput={estado:q.estado,rel_persona_id:{back_adscripcion_persona_id:{some:{unidad_id:unitId,...active()}}},...(q.buscar?{correo:{contains:q.buscar,mode:'insensitive'}}:{})};
  const [total,items]=await Promise.all([db.usuario.count({where}),db.usuario.findMany({where,select:userSelect,skip:(q.pagina-1)*q.limite,take:q.limite,orderBy:{id:'asc'}})]);return {total,items};
 }
 async createUser(p:Principal,d:CreateUserDto){
  const u=await this.write(p,'users.create','members.user.create',async t=>{
   const person=await t.persona.create({data:{nombres:d.nombres.trim(),apellidos:d.apellidos.trim(),celular:d.celular,fecha_nacimiento:birth(d.fechaNacimiento)}});
   const user=await t.usuario.create({data:{persona_id:person.id,correo:d.correo.trim().toLowerCase()},select:userSelect});
   const role=await t.rol.findUniqueOrThrow({where:{codigo:'EXTERNAL_USER'}});
   await t.usuarioRol.create({data:{usuario_id:user.id,rol_id:role.id,alcance:'PROPIO',origen:'ADMINISTRATIVO',asignado_por_id:p.user.id,motivo:'Alta administrativa'}});
   return user;
  });
  // No administrator sets a user's password. Verify email, then use recovery to establish it.
  let correoEnviado=true;try{await this.auth.requestCode(u.correo,'VERIFICAR_CORREO');}catch{correoEnviado=false;}
  return {...u,correoEnviado};
 }
 async profile(p:Principal,id:string){
  if(id===p.user.id)await this.rbac.require(p,'profile.self',{ownerId:id});else await this.readMembers(p);
  const db=await this.db.getClient();const u=await db.usuario.findUnique({where:{id},select:{...userSelect,rel_persona_id:true}});if(!u)throw missing();return u;
 }
 async editProfile(p:Principal,id:string,d:ProfileDto){
  const own=id===p.user.id;return this.write(p,own?'profile.self':'users.manage','members.profile.edit',async t=>{
   const u=own?await this.target(t,id):await this.protectedTarget(t,p,id);
   const person=await t.persona.update({where:{id:u.persona_id},data:d});
   const complete=!!(person.nombres.trim()&&person.apellidos.trim()&&person.celular&&person.fecha_nacimiento&&person.tipo_documento&&person.documento_identidad&&person.domicilio);
   await t.usuario.update({where:{id},data:{expediente_completo:complete}});
   return {persona:person,expedienteCompleto:complete};
  },own?{ownerId:id}:{});
 }
 async status(p:Principal,id:string,d:StatusDto){return this.write(p,'users.status.change','members.status',async t=>{
  const u=await this.protectedTarget(t,p,id);if(d.estado==='ACTIVO'&&!u.correo_verificado_en)throw new BadRequestException('Correo no verificado');
  if(u.estado===d.estado)return {ok:true};
  await t.usuario.update({where:{id},data:{estado:d.estado,bloqueado_hasta:null}});
  await t.historialEstadoUsuario.create({data:{usuario_id:id,estado_anterior:u.estado,estado_nuevo:d.estado,motivo:d.motivo,actor_id:p.user.id}});
  await t.sesionUsuario.updateMany({where:{usuario_id:id,revocado_en:null},data:{revocado_en:new Date()}});
  return {ok:true};
 });}
 async security(p:Principal,id:string,d:SecurityDto){return this.write(p,'users.mfa.require','members.security',async t=>{
  await this.protectedTarget(t,p,id);
  if(d.inactividad_minutos&&d.duracion_maxima_minutos&&d.inactividad_minutos>d.duracion_maxima_minutos)throw new BadRequestException('Duración incompatible');
  const data={...d,modificado_por_id:p.user.id};
  const row=await t.politicaSeguridadUsuario.upsert({where:{usuario_id:id},create:{usuario_id:id,...data},update:data});
  await t.sesionUsuario.updateMany({where:{usuario_id:id,revocado_en:null},data:{revocado_en:new Date()}});return row;
 });}
 async history(p:Principal,id:string){
  if(id===p.user.id)await this.rbac.require(p,'profile.self',{ownerId:id});else await this.readMembers(p);
  const db=await this.db.getClient(),u=await this.target(db,id);
  return {estados:await db.historialEstadoUsuario.findMany({where:{usuario_id:id},orderBy:{creado_en:'desc'}}),adscripciones:await db.adscripcion.findMany({where:{persona_id:u.persona_id},include:{rel_unidad_id:true},orderBy:{desde:'desc'}}),cargos:await db.asignacionCargo.findMany({where:{persona_id:u.persona_id},include:{rel_cargo_id:true},orderBy:{desde:'desc'}}),responsabilidades:await db.responsableUnidad.findMany({where:{persona_id:u.persona_id},orderBy:{desde:'desc'}})};
 }
 async appointDirector(p:Principal,id:string,reason:string){
  const db=await this.db.getClient();
  return db.$transaction(async t=>{
   await t.$queryRaw`SELECT pg_advisory_xact_lock(12004)::text`;
   await this.rbac.requireInTransaction(t,p,'roles.elevated.grant');
   const session=await t.sesionUsuario.findUnique({where:{id:p.sessionId}});
   if(!session?.mfa_verificado_en||id===p.user.id||!await t.usuarioRol.findFirst({where:{usuario_id:p.user.id,alcance:'GLOBAL',...active(),rel_rol_id:{codigo:'SUPER_ADMIN',activo:true}}}))throw denied();
   const cargo=await t.cargo.findUniqueOrThrow({where:{codigo:'DIRECTOR'}});
   const unit=await t.unidadOrganizacional.findUniqueOrThrow({where:{codigo:'DIR'}});
   if(await t.asignacionCargo.count({where:{cargo_id:cargo.id,revocado_en:null,OR:[{hasta:null},{hasta:{gt:new Date()}}]}}))throw new ConflictException('Dirección ya designada; sucesión requiere procedimiento separado');
   const u=await this.protectedTarget(t,p,id);
   if(u.estado!=='ACTIVO'||age(u.rel_persona_id.fecha_nacimiento)<18)throw denied();
   const row=await t.asignacionCargo.create({data:{persona_id:u.persona_id,cargo_id:cargo.id,unidad_id:unit.id,asignado_por_id:p.user.id,motivo:reason}});
   await t.politicaSeguridadUsuario.upsert({where:{usuario_id:id},create:{usuario_id:id,mfa_requerido:true,motivo:'Cargo Dirección',modificado_por_id:p.user.id},update:{mfa_requerido:true,motivo:'Cargo Dirección',modificado_por_id:p.user.id}});
   await t.sesionUsuario.updateMany({where:{usuario_id:id,revocado_en:null},data:{revocado_en:new Date()}});
   await t.auditoria.create({data:{actor_id:p.user.id,accion:'members.director.bootstrap',recurso:'members',recurso_id:row.id,resultado:'OK',metadatos:{motivo:reason}}});return row;
  },{timeout:15000});
 }
 async grantCredentialReviewer(p:Principal,id:string,reason:string){return this.write(p,'admission.approve','members.credentials.grant',async t=>{
  const u=await this.protectedTarget(t,p,id);if(u.estado!=='ACTIVO'||age(u.rel_persona_id.fecha_nacimiento)<18)throw denied();
  const permission=await t.permiso.findUniqueOrThrow({where:{codigo:'credentials.verify'}});
  if(await t.usuarioPermiso.findFirst({where:{usuario_id:id,permiso_id:permission.id,...active()}}))throw new ConflictException('Permiso vigente');
  return t.usuarioPermiso.create({data:{usuario_id:id,permiso_id:permission.id,alcance:'GLOBAL',autorizado_por_id:p.user.id,motivo:reason}});
 });}
 async revokeCredentialReviewer(p:Principal,id:string,reason:string){return this.write(p,'admission.approve','members.credentials.revoke',async t=>{
  const row=await t.usuarioPermiso.findUnique({where:{id},include:{rel_permiso_id:true}});if(!row||row.rel_permiso_id.codigo!=='credentials.verify'||row.revocado_en||row.desde>new Date())throw missing();
  await t.usuarioPermiso.update({where:{id},data:{revocado_en:new Date()}});
  await t.auditoria.create({data:{actor_id:p.user.id,accion:'members.credentials.reason',recurso:'members',recurso_id:id,resultado:'OK',metadatos:{motivo:reason}}});return {ok:true};
 });}
 async units(p:Principal){await this.rbac.require(p,'profile.self',{ownerId:p.user.id});return (await this.db.getClient()).unidadOrganizacional.findMany({orderBy:{codigo:'asc'}});}
 async createUnit(p:Principal,d:UnitDto){return this.write(p,'units.manage','members.unit.create',async t=>{
  const parent=await t.unidadOrganizacional.findUnique({where:{id:d.padre_id}});if(!parent?.activo)throw missing();
  if(d.tipo==='AREA'?parent.tipo!=='SECRETARIA':!['AREA','UNIDAD'].includes(parent.tipo))throw new BadRequestException('Jerarquía incompatible');
  return t.unidadOrganizacional.create({data:d});
 });}
 async editUnit(p:Principal,id:string,d:UnitEditDto){return this.write(p,'units.manage','members.unit.edit',async t=>{
  const u=await t.unidadOrganizacional.findUnique({where:{id}});if(!u)throw missing();
  if(['DIR','SEC','ESP','ASE','RH_VOL','RH_PRA','RH_MOD'].includes(u.codigo))throw denied();
  if(d.activo===false&&(await t.unidadOrganizacional.count({where:{padre_id:id,activo:true}})||await t.adscripcion.count({where:{unidad_id:id,...active()}})||await t.usuarioRol.count({where:{unidad_id:id,...active()}})||await t.usuarioPermiso.count({where:{unidad_id:id,...active()}})||await t.responsableUnidad.count({where:{unidad_id:id,...active()}})))throw new ConflictException('Unidad con dependencias vigentes');
  return t.unidadOrganizacional.update({where:{id},data:d});
 });}
 async catalog(p:Principal,kind:'cargo'|'carrera'|'especialidad'){await this.rbac.require(p,'profile.self',{ownerId:p.user.id});const db=await this.db.getClient();if(kind==='cargo')return db.cargo.findMany({orderBy:{nombre:'asc'}});if(kind==='carrera')return db.carrera.findMany({orderBy:{nombre:'asc'}});return db.especialidad.findMany({orderBy:{nombre:'asc'}});}
 async createCatalog(p:Principal,kind:'cargo'|'carrera'|'especialidad',d:CatalogDto){return this.write<unknown>(p,'units.manage','members.catalog.create',async t=>{if(kind==='cargo')return t.cargo.create({data:d});if(kind==='carrera')return t.carrera.create({data:d});return t.especialidad.create({data:d});});}
 async editCatalog(p:Principal,kind:'cargo'|'carrera'|'especialidad',id:string,d:CatalogEditDto){return this.write<unknown>(p,'units.manage','members.catalog.edit',async t=>{
  if(kind==='cargo'){const c=await t.cargo.findUnique({where:{id}});if(!c)throw missing();if(c.protegido||['DIRECTOR','ENCARGADO_AREA','SUPERVISOR_PROFESIONAL'].includes(c.codigo))throw denied();return t.cargo.update({where:{id},data:d});}
  if(kind==='carrera')return t.carrera.update({where:{id},data:d});return t.especialidad.update({where:{id},data:d});
 });}
 async assign(p:Principal,d:AssignmentDto,kind:'adscription'|'responsibility'){
  const code=kind==='adscription'?'membership.change':'responsibilities.manage.global';
  return this.write<unknown>(p,code,'members.'+kind+'.grant',async t=>{
   const u=await this.protectedTarget(t,p,d.usuarioId);const unit=await t.unidadOrganizacional.findUnique({where:{id:d.unidadId}});
   if(u.estado!=='ACTIVO'||!unit?.activo||['DIR','SEC','RH_VOL','RH_PRA','RH_MOD'].includes(unit.codigo))throw new BadRequestException('Usuario o unidad no elegible');
   const common={persona_id:u.persona_id,unidad_id:unit.id,hasta:expiry(d.hasta)};
   if(kind==='adscription'){if(await t.adscripcion.findFirst({where:{persona_id:u.persona_id,unidad_id:unit.id,...active()}}))throw new ConflictException('Adscripción existente');return t.adscripcion.create({data:{...common,asignado_por_id:p.user.id,motivo:d.motivo}});}
   if(await t.responsableUnidad.findFirst({where:{unidad_id:unit.id,...active()}}))throw new ConflictException('Unidad con responsable vigente');
   return t.responsableUnidad.create({data:{...common,autorizado_por_id:p.user.id}});
  });
 }
 async assignCargo(p:Principal,d:CargoAssignmentDto){return this.write(p,'membership.change','members.cargo.grant',async t=>{
  const u=await this.protectedTarget(t,p,d.usuarioId),c=await t.cargo.findUnique({where:{id:d.cargoId}}),unit=await t.unidadOrganizacional.findUnique({where:{id:d.unidadId}});
  if(!c?.activo||!unit?.activo||u.estado!=='ACTIVO'||['DIRECTOR','SUPERVISOR_PROFESIONAL'].includes(c.codigo))throw denied();
  if(c.codigo==='ENCARGADO_AREA'&&(unit.tipo!=='AREA'||age(u.rel_persona_id.fecha_nacimiento)<18))throw new BadRequestException('Se requiere área');
  if(await t.asignacionCargo.findFirst({where:{...(c.codigo==='ENCARGADO_AREA'?{}:{persona_id:u.persona_id}),cargo_id:c.id,unidad_id:unit.id,...active()}}))throw new ConflictException('Cargo vigente');
  const row=await t.asignacionCargo.create({data:{persona_id:u.persona_id,cargo_id:c.id,unidad_id:unit.id,asignado_por_id:p.user.id,motivo:d.motivo,hasta:expiry(d.hasta)}});
  if(c.codigo==='ENCARGADO_AREA'){
   const role=await t.rol.findUniqueOrThrow({where:{codigo:'AREA_MANAGER'}});
   if(!await t.usuarioRol.findFirst({where:{usuario_id:u.id,rol_id:role.id,unidad_id:unit.id,...active()}}))await t.usuarioRol.create({data:{usuario_id:u.id,rol_id:role.id,alcance:'AREA',unidad_id:unit.id,origen:'VINCULACION',origen_referencia:row.id,asignado_por_id:p.user.id,motivo:d.motivo,hasta:row.hasta}});
  }
  return row;
 });}
 async revokeAssignment(p:Principal,id:string,kind:'adscription'|'responsibility'|'cargo',reason:string){return this.write(p,kind==='responsibility'?'responsibilities.manage.global':'membership.change','members.'+kind+'.revoke',async t=>{
  const at=new Date();
  if(kind==='adscription'){
   const a=await t.adscripcion.findUnique({where:{id},include:{rel_unidad_id:true}});if(!a||a.revocado_en||a.desde>at)throw missing();if(Object.values(modalities).some(x=>x===a.rel_unidad_id.codigo))throw denied();
   await t.adscripcion.update({where:{id},data:{revocado_en:at}});
  }else if(kind==='responsibility'){
   const a=await t.responsableUnidad.findUnique({where:{id}});if(!a||a.revocado_en||a.desde>at)throw missing();await t.responsableUnidad.update({where:{id},data:{revocado_en:at}});
  }else{
   const a=await t.asignacionCargo.findUnique({where:{id},include:{rel_cargo_id:true}});if(!a||a.revocado_en||a.desde>at)throw missing();if(a.rel_cargo_id.codigo==='DIRECTOR')throw denied();
   await t.asignacionCargo.update({where:{id},data:{revocado_en:at}});
   await t.usuarioRol.updateMany({where:{origen:'VINCULACION',origen_referencia:id,revocado_en:null},data:{revocado_en:at}});
  }
  await t.auditoria.create({data:{actor_id:p.user.id,accion:'members.assignment.reason',recurso:'members',recurso_id:id,resultado:'OK',metadatos:{motivo:reason}}});return {ok:true};
 });}
 async membership(p:Principal,id:string,d:MembershipDto){return this.write<unknown>(p,'membership.change','members.membership',async t=>{
  const u=await this.protectedTarget(t,p,id);if(u.estado!=='ACTIVO')throw denied();
  const at=new Date(),units=await t.unidadOrganizacional.findMany({where:{codigo:{in:Object.values(modalities)}}});
  if(d.modalidad!=='NINGUNA'){
   await this.rbac.requireInTransaction(t,p,'admission.approve');
   if(age(u.rel_persona_id.fecha_nacimiento)<18){
    if(!await t.autorizacionParental.findFirst({where:{finalidad:'POSTULACION',estado:'VERIFICADO',...active(at),rel_relacion_tutor_id:{menor_persona_id:u.persona_id,estado:'VERIFICADO',...active(at)},rel_evidencia_id:{estado_seguridad:'SEGURO',eliminado_en:null}}}))throw new BadRequestException('Aval parental vigente requerido');
   }
  }
  await t.adscripcion.updateMany({where:{persona_id:u.persona_id,unidad_id:{in:units.map(x=>x.id)},...active(at)},data:{revocado_en:at}});
  const role=await t.rol.findUniqueOrThrow({where:{codigo:'VOLUNTEER'}});
  await t.usuarioRol.updateMany({where:{usuario_id:id,rol_id:role.id,...active(at)},data:{revocado_en:at}});
  if(d.modalidad==='NINGUNA')return {ok:true};
  const unit=units.find(x=>x.codigo===modalities[d.modalidad as keyof typeof modalities]&&x.activo);if(!unit)throw missing();
  const a=await t.adscripcion.create({data:{persona_id:u.persona_id,unidad_id:unit.id,asignado_por_id:p.user.id,motivo:d.motivo}});
  await t.usuarioRol.create({data:{usuario_id:id,rol_id:role.id,alcance:'PROPIO',origen:'VINCULACION',origen_referencia:a.id,asignado_por_id:p.user.id,motivo:d.motivo}});return a;
 });}
 async institutions(p:Principal){await this.rbac.require(p,'profile.self',{ownerId:p.user.id});const db=await this.db.getClient();return db.institucion.findMany({where:{activo:true},select:{id:true,nombre:true,tipo:true},orderBy:{nombre:'asc'}});}
 async institutionAdmin(p:Principal){await this.rbac.require(p,'institutions.representatives.grant');return (await this.db.getClient()).institucion.findMany({orderBy:{nombre:'asc'}});}
 async createInstitution(p:Principal,d:InstitutionDto){return this.write(p,'institutions.representatives.grant','members.institution.create',t=>t.institucion.create({data:d}));}
 async editInstitution(p:Principal,id:string,d:InstitutionDto){return this.write(p,'institutions.representatives.grant','members.institution.edit',t=>t.institucion.update({where:{id},data:d}));}
 async deactivateInstitution(p:Principal,id:string,reason:string){return this.write(p,'institutions.representatives.grant','members.institution.deactivate',async t=>{
  const row=await t.institucion.findUnique({where:{id}});if(!row)throw missing();
  const at=new Date();await t.institucion.update({where:{id},data:{activo:false}});
  await t.accesoInstitucional.updateMany({where:{institucion_id:id,revocado_en:null,desde:{lte:at}},data:{revocado_en:at}});
  await t.usuarioRol.updateMany({where:{institucion_id:id,revocado_en:null,desde:{lte:at}},data:{revocado_en:at}});
  await t.usuarioPermiso.updateMany({where:{institucion_id:id,revocado_en:null,desde:{lte:at}},data:{revocado_en:at}});
  await t.auditoria.create({data:{actor_id:p.user.id,accion:'members.institution.reason',recurso:'members',recurso_id:id,resultado:'OK',metadatos:{motivo:reason}}});
  return {ok:true};
 });}
 async representatives(p:Principal,id:string){await this.rbac.require(p,'institutions.representatives.grant');return (await this.db.getClient()).accesoInstitucional.findMany({where:{institucion_id:id},orderBy:{desde:'desc'}});}
 async representative(p:Principal,id:string,d:RepresentativeDto){return this.write(p,'institutions.representatives.grant','members.representative.grant',async t=>{
  const u=await this.protectedTarget(t,p,d.usuarioId),i=await t.institucion.findUnique({where:{id}});
  if(!i?.activo||u.estado!=='ACTIVO'||age(u.rel_persona_id.fecha_nacimiento)<18)throw denied();
  if(await t.accesoInstitucional.findFirst({where:{usuario_id:u.id,institucion_id:id,...active()}}))throw new ConflictException('Vínculo vigente');
  const row=await t.accesoInstitucional.create({data:{usuario_id:u.id,institucion_id:id,cargo:d.cargo,autorizado_por_id:p.user.id,motivo:d.motivo,hasta:expiry(d.hasta)}});
  const role=await t.rol.findUniqueOrThrow({where:{codigo:'INSTITUTION_REP'}});
  await t.usuarioRol.create({data:{usuario_id:u.id,rol_id:role.id,alcance:'INSTITUCION',institucion_id:id,origen:'INSTITUCIONAL',origen_referencia:row.id,asignado_por_id:p.user.id,motivo:d.motivo,hasta:row.hasta}});return row;
 });}
 async revokeRepresentative(p:Principal,id:string,reason:string){return this.write(p,'institutions.representatives.grant','members.representative.revoke',async t=>{
  const row=await t.accesoInstitucional.findUnique({where:{id}});if(!row||row.revocado_en||row.desde>new Date())throw missing();
  const at=new Date();await t.accesoInstitucional.update({where:{id},data:{revocado_en:at}});
  await t.usuarioRol.updateMany({where:{usuario_id:row.usuario_id,institucion_id:row.institucion_id,revocado_en:null,rel_rol_id:{codigo:'INSTITUTION_REP'}},data:{revocado_en:at}});
  await t.auditoria.create({data:{actor_id:p.user.id,accion:'members.representative.reason',recurso:'members',recurso_id:id,resultado:'OK',metadatos:{motivo:reason}}});return {ok:true};
 });}
 async pendingReviews(p:Principal,kind:'family'|'credentials'){
  await this.rbac.require(p,kind==='family'?'admission.approve':'credentials.verify');const db=await this.db.getClient();
  if(kind==='credentials')return db.acreditacionProfesional.findMany({where:{estado:'PENDIENTE'},orderBy:{creado_en:'asc'},take:100});
  return {relaciones:await db.relacionTutor.findMany({where:{estado:'PENDIENTE',revocado_en:null},take:100}),avales:await db.autorizacionParental.findMany({where:{estado:'PENDIENTE',revocado_en:null},take:100})};
 }
 async revokeFamily(p:Principal,id:string,kind:'tutor'|'aval',reason:string){return this.write(p,'admission.approve','members.family.revoke',async t=>{
  const at=new Date();
  if(kind==='tutor'){
   const row=await t.relacionTutor.findUnique({where:{id}});if(!row||row.revocado_en||row.desde>at)throw missing();
   await t.relacionTutor.update({where:{id},data:{estado:'REVOCADO',revocado_en:at}});
   await t.autorizacionParental.updateMany({where:{relacion_tutor_id:id,revocado_en:null,desde:{lte:at}},data:{estado:'REVOCADO',revocado_en:at}});
  }else{const row=await t.autorizacionParental.findUnique({where:{id}});if(!row||row.revocado_en||row.desde>at)throw missing();await t.autorizacionParental.update({where:{id},data:{estado:'REVOCADO',revocado_en:at}});}
  await t.auditoria.create({data:{actor_id:p.user.id,accion:'members.family.reason',recurso:'members',recurso_id:id,resultado:'OK',metadatos:{motivo:reason}}});return {ok:true};
 });}
 async formation(p:Principal,d:FormationDto){return this.write(p,'profile.self','members.formation',async t=>{
  if(!await t.carrera.findFirst({where:{id:d.carrera_id,activo:true}}))throw missing();
  return t.formacionAcademica.create({data:{...d,persona_id:p.user.persona_id}});
 },{ownerId:p.user.id});}
 async specialty(p:Principal,id:string){return this.write(p,'profile.self','members.specialty.declare',async t=>{
  if(!await t.especialidad.findFirst({where:{id,activo:true}}))throw missing();
  if(await t.personaEspecialidad.findFirst({where:{persona_id:p.user.persona_id,especialidad_id:id,...active()}}))throw new ConflictException('Especialidad vigente');
  return t.personaEspecialidad.create({data:{persona_id:p.user.persona_id,especialidad_id:id}});
 },{ownerId:p.user.id});}
 async accreditation(p:Principal,d:AccreditationDto){return this.write(p,'profile.self','members.accreditation.submit',async t=>{
  const f=await t.formacionAcademica.findFirst({where:{id:d.formacion_id,persona_id:p.user.persona_id,condicion:'TITULADO'}});
  const doc=await t.documento.findFirst({where:{id:d.documento_id,propietario_id:p.user.persona_id,contexto:'ACREDITACION',eliminado_en:null}});
  if(!f||!doc||doc.estado_seguridad==='RECHAZADO')throw denied();
  if(d.especialidad_id&&!await t.especialidad.findFirst({where:{id:d.especialidad_id,activo:true}}))throw missing();
  return t.acreditacionProfesional.create({data:d});
 },{ownerId:p.user.id});}
 async credentialReview(p:Principal,id:string,d:ReviewDto){return this.write(p,'credentials.verify','members.accreditation.review',async t=>{
  const a=await t.acreditacionProfesional.findUnique({where:{id},include:{rel_formacion_id:true,rel_documento_id:true}});if(!a)throw missing();
  if(a.rel_formacion_id.persona_id===p.user.persona_id||a.estado==='REVOCADO')throw denied();
  if(d.estado==='VERIFICADO'&&(a.rel_formacion_id.condicion!=='TITULADO'||a.rel_documento_id.estado_seguridad!=='SEGURO'||a.rel_documento_id.eliminado_en))throw new BadRequestException('Título y PDF seguro requeridos');
  return t.acreditacionProfesional.update({where:{id},data:{estado:d.estado,verificado_por_id:p.user.id,verificado_en:new Date(),observaciones:d.motivo}});
 });}
 async professional(p:Principal,id:string){
  if(id!==p.user.id)await this.rbac.require(p,'credentials.verify');else await this.rbac.require(p,'profile.self',{ownerId:id});
  const db=await this.db.getClient(),u=await this.target(db,id);
  const formaciones=await db.formacionAcademica.findMany({where:{persona_id:u.persona_id}});
  const acreditaciones=await db.acreditacionProfesional.findMany({where:{formacion_id:{in:formaciones.map(x=>x.id)}}});
  const at=new Date();const seguros=new Set((await db.documento.findMany({where:{id:{in:acreditaciones.map(a=>a.documento_id)},estado_seguridad:'SEGURO',eliminado_en:null},select:{id:true}})).map(d=>d.id));return {formaciones,acreditaciones,especialidades:await db.personaEspecialidad.findMany({where:{persona_id:u.persona_id,...active()},include:{rel_especialidad_id:true}}),requiereSupervision:!acreditaciones.some(a=>seguros.has(a.documento_id)&&a.estado==='VERIFICADO'&&(!a.vigente_desde||a.vigente_desde<=at)&&(!a.vigente_hasta||a.vigente_hasta>=at)),nota:'Elegibilidad general; validar especialidad y caso en módulo profesional'};
 }
 async emergency(p:Principal,d:EmergencyDto){return this.write(p,'profile.self','members.emergency',async t=>{
  const existing=await t.contactoEmergencia.findFirst({where:{persona_id:p.user.persona_id}});
  return existing?t.contactoEmergencia.update({where:{id:existing.id},data:d}):t.contactoEmergencia.create({data:{...d,persona_id:p.user.persona_id}});
 },{ownerId:p.user.id});}
 async tutor(p:Principal,d:TutorDto){return this.write(p,'profile.self','members.tutor.submit',async t=>{
  if(p.user.persona_id!==d.tutorPersonaId&&p.user.persona_id!==d.menorPersonaId)throw denied();
  const [adult,minor]=await Promise.all([t.persona.findUnique({where:{id:d.tutorPersonaId}}),t.persona.findUnique({where:{id:d.menorPersonaId}})]);
  if(!adult||!minor||age(adult.fecha_nacimiento)<18||age(minor.fecha_nacimiento)<0||age(minor.fecha_nacimiento)>=18||adult.id===minor.id)throw new BadRequestException('Relación inválida');
  return t.relacionTutor.create({data:{tutor_persona_id:adult.id,menor_persona_id:minor.id,relacion:d.relacion}});
 },{ownerId:p.user.id});}
 async reviewTutor(p:Principal,id:string,d:ReviewDto){return this.write(p,'admission.approve','members.tutor.review',async t=>{
  const a=await t.relacionTutor.findUnique({where:{id}});if(!a||a.revocado_en)throw missing();if([a.tutor_persona_id,a.menor_persona_id].includes(p.user.persona_id))throw denied();
  return t.relacionTutor.update({where:{id},data:{estado:d.estado,verificado_por_id:p.user.id,verificado_en:new Date()}});
 });}
 async aval(p:Principal,d:AvalDto){return this.write(p,'profile.self','members.aval.submit',async t=>{
  const relation=await t.relacionTutor.findFirst({where:{id:d.relacion_tutor_id,tutor_persona_id:p.user.persona_id,estado:'VERIFICADO',...active()}});
  const doc=await t.documento.findFirst({where:{id:d.evidencia_id,propietario_id:p.user.persona_id,contexto:'AVAL_PARENTAL',eliminado_en:null}});
  if(!relation||!doc||doc.estado_seguridad==='RECHAZADO')throw denied();
  return t.autorizacionParental.create({data:d});
 },{ownerId:p.user.id});}
 async reviewAval(p:Principal,id:string,d:ReviewDto){return this.write(p,'admission.approve','members.aval.review',async t=>{
  const a=await t.autorizacionParental.findUnique({where:{id},include:{rel_relacion_tutor_id:true,rel_evidencia_id:true}});if(!a||a.revocado_en)throw missing();
  const r=a.rel_relacion_tutor_id;if([r.tutor_persona_id,r.menor_persona_id].includes(p.user.persona_id))throw denied();
  if(d.estado==='VERIFICADO'&&(r.estado!=='VERIFICADO'||r.revocado_en||r.desde>new Date()||r.hasta&&r.hasta<=new Date()||a.rel_evidencia_id.estado_seguridad!=='SEGURO'||a.rel_evidencia_id.eliminado_en))throw new BadRequestException('Relación y evidencia seguras requeridas');
  return t.autorizacionParental.update({where:{id},data:{estado:d.estado,verificado_por_id:p.user.id,verificado_en:new Date()}});
 });}
 async family(p:Principal){await this.rbac.require(p,'profile.self',{ownerId:p.user.id});const db=await this.db.getClient();const relaciones=await db.relacionTutor.findMany({where:{OR:[{tutor_persona_id:p.user.persona_id},{menor_persona_id:p.user.persona_id}]}});return {relaciones,avales:await db.autorizacionParental.findMany({where:{relacion_tutor_id:{in:relaciones.map(x=>x.id)}}}),emergencia:await db.contactoEmergencia.findMany({where:{persona_id:p.user.persona_id}})};}
}
