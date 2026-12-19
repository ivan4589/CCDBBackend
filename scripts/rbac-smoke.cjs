require('dotenv/config');
const assert=require('node:assert/strict');
const {randomBytes,randomUUID}=require('node:crypto');
const {DatabaseService}=require('../dist/infrastructure/database.service.js');
const {RbacService}=require('../dist/rbac/rbac.service.js');
const {validateLocalEnvironment}=require('../dist/config/local-environment.js');
const marker=randomBytes(8).toString('hex');
const suffix=marker.toUpperCase();
let passed=0;
function ok(value,label){assert.ok(value,label);console.log('PASS '+label);passed++;}
async function forbidden(fn){await assert.rejects(fn,e=>typeof e.getStatus==='function'&&e.getStatus()===403);}
async function main(){
 validateLocalEnvironment(process.env);
 const database=new DatabaseService();
 try{
  const client=await database.getClient();
  const rollback=new Error('RBAC fixture rollback');
  try{await client.$transaction(async t=>{
   // Each assertion uses the same real database transaction; rollback all fixtures and audit.
   const proxy=new Proxy(t,{get(target,key){if(key==='$transaction')return async fn=>fn(t);return Reflect.get(target,key);}});
   const service=new RbacService({getClient:async()=>proxy});
   const actor=async(tag,roleCode,scope,unitId=null,institutionId=null,mfa=true,author=null)=>{
    const person=await t.persona.create({data:{nombres:'RBAC Test',apellidos:tag,fecha_nacimiento:new Date('1990-01-01')}});
    const u=await t.usuario.create({data:{persona_id:person.id,correo:'rbac-'+tag+'-'+marker+'@example.invalid',estado:'ACTIVO',correo_verificado_en:new Date()}});
    const role=await t.rol.findUniqueOrThrow({where:{codigo:roleCode}});
    await t.usuarioRol.create({data:{usuario_id:u.id,rol_id:role.id,alcance:scope,unidad_id:unitId,institucion_id:institutionId,origen:'ADMINISTRATIVO',asignado_por_id:author??u.id,motivo:'Prueba transaccional'}});
    const session=await t.sesionUsuario.create({data:{usuario_id:u.id,refresh_hash:randomBytes(32).toString('hex'),familia_id:randomUUID(),expira_en:new Date(Date.now()+3600000),mfa_verificado_en:mfa?new Date():null}});
    return {user:u,sessionId:session.id,familyId:session.familia_id,roles:[roleCode],limited:false};
   };
   const superadmin=await actor('super','SUPER_ADMIN','GLOBAL');
   const external=await actor('external','EXTERNAL_USER','PROPIO',null,null,false,superadmin.user.id);
   const managerArea=await t.unidadOrganizacional.findUniqueOrThrow({where:{codigo:'COM'}});
   const child=await t.unidadOrganizacional.findUniqueOrThrow({where:{codigo:'COM_RAD'}});
   const other=await t.unidadOrganizacional.findUniqueOrThrow({where:{codigo:'RH'}});
   const manager=await actor('manager','AREA_MANAGER','AREA',managerArea.id,null,true,superadmin.user.id);
   const director=await actor('director','ADMIN','GLOBAL',null,null,true,superadmin.user.id);
   const dirUnit=await t.unidadOrganizacional.findUniqueOrThrow({where:{codigo:'DIR'}});
   const dirCargo=await t.cargo.findUniqueOrThrow({where:{codigo:'DIRECTOR'}});
   await t.asignacionCargo.create({data:{persona_id:director.user.persona_id,cargo_id:dirCargo.id,unidad_id:dirUnit.id,asignado_por_id:superadmin.user.id,motivo:'Prueba ficticia'}});
   await service.require(external,'profile.self',{ownerId:external.user.id});
   await forbidden(()=>service.require(external,'profile.self',{ownerId:superadmin.user.id}));
   await forbidden(()=>service.roles(external));
   ok(true,'Acceso propio y denegación de administración al externo');
   await service.require(manager,'members.read.area',{unitId:child.id});
   await forbidden(()=>service.require(manager,'members.read.area',{unitId:other.id}));
   await forbidden(()=>service.require(manager,'members.read.global'));
   ok(true,'Aislamiento por área y descendientes');
   await forbidden(()=>service.require(superadmin,'membership.change'));
   await service.require(director,'membership.change');
   await forbidden(()=>service.require(superadmin,'clinical.notes.read',{unitId:child.id}));
   ok(true,'Dirección separada y confidencialidad');
   const institution=await t.institucion.create({data:{nombre:'Colegio ficticio '+marker,tipo:'COLEGIO'}});
   const institution2=await t.institucion.create({data:{nombre:'Otro ficticio '+marker,tipo:'COLEGIO'}});
   const rep=await actor('rep','INSTITUTION_REP','INSTITUCION',null,institution.id,true,superadmin.user.id);
   await t.accesoInstitucional.create({data:{usuario_id:rep.user.id,institucion_id:institution.id,cargo:'Representante',autorizado_por_id:director.user.id,motivo:'Prueba ficticia'}});
   ok(await service.eligibleForResource(rep,'reports.shared.read',{institutionId:institution.id}),'Elegibilidad institucional');
   ok(!await service.eligibleForResource(rep,'reports.shared.read',{institutionId:institution2.id}),'Aislamiento entre instituciones');
   await forbidden(()=>service.require(rep,'reports.shared.read',{institutionId:institution.id}));
   ok(true,'No se concede acceso directo a informes');
   const role=await service.createRole(superadmin,{codigo:'TEST_'+suffix,nombre:'Rol de prueba'});
   const permission=await service.createPermission(superadmin,{codigo:'custom.test.'+marker,recurso:'test',accion:'read',alcance:'PROPIO'});
   await service.rolePermission(superadmin,role.id,permission.id,true);
   const d={usuarioId:external.user.id,elementoId:role.id,alcance:'PROPIO',motivo:'Prueba ficticia',hasta:new Date(Date.now()+60000).toISOString()};
   const assignment=await service.grantOne(superadmin,d,'role');
   await service.require(external,permission.codigo,{ownerId:external.user.id});
   await forbidden(()=>service.grantOne(superadmin,{...d,usuarioId:superadmin.user.id},'role'));
   const protectedRole=await t.rol.findUniqueOrThrow({where:{codigo:'SUPER_ADMIN'}});
   await forbidden(()=>service.editRole(superadmin,protectedRole.id,{activo:false}));
   await forbidden(()=>service.grantOne(superadmin,{...d,elementoId:protectedRole.id,alcance:'GLOBAL'},'role'));
   ok(true,'Rol personalizado, asignación temporal y protección de privilegios');
   await service.revoke(superadmin,assignment.id,'role','Prueba revocación');
   await forbidden(()=>service.require(external,permission.codigo,{ownerId:external.user.id}));
   const direct=await service.grantOne(superadmin,{...d,elementoId:permission.id},'permission');
   await service.require(external,permission.codigo,{ownerId:external.user.id});
   await service.revoke(superadmin,direct.id,'permission','Prueba revocación');
   await forbidden(()=>service.require(external,permission.codigo,{ownerId:external.user.id}));
   ok(true,'Permiso individual y revocación inmediata');
   const audit=await t.auditoria.count({where:{actor_id:superadmin.user.id,recurso:'rbac',resultado:'OK'}});
   ok(audit>=5,'Auditoría de cambios RBAC');
   throw rollback;
  },{timeout:60000});}catch(e){if(e!==rollback)throw e;}
  const retained=await client.usuario.count({where:{correo:{endsWith:'-'+marker+'@example.invalid'}}});
  assert.equal(retained,0);console.log('Pruebas RBAC superadas: '+passed+'. Fixtures revertidos.');
 }finally{await database.onModuleDestroy();}
}
main().catch(e=>{console.error('Fallo RBAC: '+e.message);process.exitCode=1;});
