require('dotenv/config');
const assert=require('node:assert/strict');
const {randomBytes,randomUUID}=require('node:crypto');
const {DatabaseService}=require('../dist/infrastructure/database.service.js');
const {RbacService}=require('../dist/rbac/rbac.service.js');
const {MembersService}=require('../dist/members/members.service.js');
const marker=randomBytes(8).toString('hex');let passed=0;
function ok(v,label){assert.ok(v,label);console.log('PASS '+label);passed++;}
async function denied(fn){await assert.rejects(fn,e=>typeof e.getStatus==='function'&&e.getStatus()===403);}
async function main(){
 const database=new DatabaseService(),db=await database.getClient(),rollback=new Error('fixture rollback');
 try{
  try{await db.$transaction(async t=>{
   const proxy=new Proxy(t,{get(target,key){if(key==='$transaction')return async fn=>fn(t);return Reflect.get(target,key);}});
   const fake={getClient:async()=>proxy};const rbac=new RbacService(fake);const service=new MembersService(fake,rbac,{requestCode:async()=>({})});
   async function actor(tag,roleCode,scope,mfa=true){
    const person=await t.persona.create({data:{nombres:'Prueba',apellidos:tag,fecha_nacimiento:new Date('1990-01-01'),celular:'70000000'}});
    const u=await t.usuario.create({data:{persona_id:person.id,correo:'f5-'+tag+'-'+marker+'@example.invalid',estado:'ACTIVO',correo_verificado_en:new Date()}});
    const role=await t.rol.findUniqueOrThrow({where:{codigo:roleCode}});
    await t.usuarioRol.create({data:{usuario_id:u.id,rol_id:role.id,alcance:scope,origen:'ADMINISTRATIVO',asignado_por_id:u.id,motivo:'Fixture'}});
    const session=await t.sesionUsuario.create({data:{usuario_id:u.id,refresh_hash:randomBytes(32).toString('hex'),familia_id:randomUUID(),expira_en:new Date(Date.now()+3600000),mfa_verificado_en:mfa?new Date():null}});
    return {user:u,sessionId:session.id,familyId:session.familia_id,roles:[roleCode],limited:false};
   }
   const superadmin=await actor('super','SUPER_ADMIN','GLOBAL'),external=await actor('external','EXTERNAL_USER','PROPIO',false),director=await actor('director','EXTERNAL_USER','PROPIO'),target=await actor('target','EXTERNAL_USER','PROPIO');
   // Director fixture is independent of existing appointments; do not change real records.
   const cargo=await t.cargo.findUniqueOrThrow({where:{codigo:'DIRECTOR'}}),unit=await t.unidadOrganizacional.findUniqueOrThrow({where:{codigo:'DIR'}});
   if(await t.asignacionCargo.count({where:{cargo_id:cargo.id,revocado_en:null,OR:[{hasta:null},{hasta:{gt:new Date()}}]}}))throw Error('La prueba de Dirección requiere una base de desarrollo sin Director vigente; no se modificaron datos existentes');
   await service.appointDirector(superadmin,director.user.id,'Designación ficticia');
   // Appointment revokes previous sessions; create fresh test MFA session.
   const ds=await t.sesionUsuario.create({data:{usuario_id:director.user.id,refresh_hash:randomBytes(32).toString('hex'),familia_id:randomUUID(),expira_en:new Date(Date.now()+3600000),mfa_verificado_en:new Date()}});
   director.sessionId=ds.id;director.familyId=ds.familia_id;
   ok((await rbac.effective(director)).director,'Dirección designada y MFA exigido');
   await denied(()=>service.list(external,{pagina:1,limite:20}));
   const users=await service.list(superadmin,{pagina:1,limite:20,buscar:marker});
   ok(users.total>=4&&!('contrasena_hash' in users.items[0]),'Listado paginado sin contraseñas');
   const profile=await service.editProfile(external,external.user.id,{celular:'71111111'});
   ok(profile.persona.celular==='71111111','Edición propia de perfil');
   await denied(()=>service.editProfile(external,target.user.id,{celular:'72222222'}));
   ok(true,'Aislamiento de perfiles');
   await denied(()=>service.membership(superadmin,target.user.id,{modalidad:'VOLUNTARIO',motivo:'Fixture'}));
   const membership=await service.membership(director,target.user.id,{modalidad:'PASANTE_PRACTICANTE',motivo:'Fixture'});
   ok(!!membership.id,'Vinculación exclusiva de Dirección');
   await service.membership(director,target.user.id,{modalidad:'MODALIDAD_TITULACION',motivo:'Cambio ficticio'});
   const roles=await t.usuarioRol.count({where:{usuario_id:target.user.id,revocado_en:null,rel_rol_id:{codigo:'VOLUNTEER'}}});
   ok(roles===1,'Cambio de modalidad conserva un rol vigente');
   const inst=await service.createInstitution(director,{nombre:'Colegio fixture '+marker,tipo:'COLEGIO'});
   const rep=await service.representative(director,inst.id,{usuarioId:target.user.id,cargo:'Representante',motivo:'Fixture'});
   const ts=await t.sesionUsuario.create({data:{usuario_id:target.user.id,refresh_hash:randomBytes(32).toString('hex'),familia_id:randomUUID(),expira_en:new Date(Date.now()+3600000),mfa_verificado_en:new Date()}});
   target.sessionId=ts.id;target.familyId=ts.familia_id;
   ok(await rbac.eligibleForResource(target,'reports.shared.read',{institutionId:inst.id}),'Vínculo institucional y rol atómicos');
   await service.revokeRepresentative(director,rep.id,'Fixture');
   ok(!await rbac.eligibleForResource(target,'reports.shared.read',{institutionId:inst.id}),'Revocación institucional efectiva');
   await service.status(director,target.user.id,{estado:'SUSPENDIDO',motivo:'Fixture'});
   ok((await t.usuario.findUniqueOrThrow({where:{id:target.user.id}})).estado==='SUSPENDIDO','Estado e historial administrativo');
   ok(await t.sesionUsuario.count({where:{usuario_id:target.user.id,revocado_en:null}})===0,'Revocación de sesiones por suspensión');
   const career=await t.carrera.findUniqueOrThrow({where:{codigo:'PSICOLOGIA'}});
   await service.formation(external,{carrera_id:career.id,institucion_formadora:'Universidad ficticia',condicion:'ESTUDIANTE'});
   ok((await service.professional(external,external.user.id)).requiereSupervision,'Estudiante requiere supervisión');
   await service.emergency(external,{nombre_completo:'Contacto ficticio',celular:'70000001',relacion:'Padre'});
   ok((await service.family(external)).emergencia.length===1,'Contacto de emergencia');
   throw rollback;
  },{timeout:60000});}catch(e){if(e!==rollback)throw e;}
  assert.equal(await db.usuario.count({where:{correo:{endsWith:'-'+marker+'@example.invalid'}}}),0);
  console.log('Pruebas fase 5 superadas: '+passed+'. Fixtures revertidos.');
 }finally{await database.onModuleDestroy();}
}
main().catch(e=>{console.error('Fallo fase 5: '+e.message);process.exitCode=1;});
