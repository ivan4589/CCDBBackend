require('dotenv/config');
const {createHash}=require('node:crypto');
const {lstat,readFile}=require('node:fs/promises');
const {resolve,join}=require('node:path');
const {DatabaseService}=require('../dist/infrastructure/database.service.js');
const {LocalStorageService}=require('../dist/infrastructure/local-storage.service.js');
const {validateLocalEnvironment}=require('../dist/config/local-environment.js');
async function main(){
 validateLocalEnvironment(process.env);
 const [id,hash,actor,confirmation]=process.argv.slice(2);
 if(!/^[0-9a-f-]{36}$/i.test(id??'')||!/^[0-9a-f]{64}$/i.test(hash??'')||!/^[0-9a-f-]{36}$/i.test(actor??'')||confirmation!=='PDF_FICTICIO_REVISADO')throw Error('Uso local: node scripts/document-review.cjs ID SHA256 ACTOR_ID PDF_FICTICIO_REVISADO');
 const database=new DatabaseService();
 try{
 const db=await database.getClient();
 const d=await db.documento.findUniqueOrThrow({where:{id}});
 const u=await db.usuario.findUniqueOrThrow({where:{id:actor}});
 if(u.estado!=='ACTIVO'||u.persona_id===d.propietario_id||d.estado_seguridad!=='PENDIENTE'||d.eliminado_en||d.sha256!==hash||!/^[0-9a-f-]{36}\.pdf$/.test(d.clave_privada))throw Error('Documento o actor no elegible');
 const owner=await db.usuario.findUnique({where:{persona_id:d.propietario_id}});
 if(!owner?.correo.endsWith('@example.invalid')||!u.correo.endsWith('@example.invalid'))throw Error('Solo cuentas ficticias locales');
 const at=new Date();
 if(!await db.usuarioRol.findFirst({where:{usuario_id:actor,alcance:'GLOBAL',revocado_en:null,desde:{lte:at},OR:[{hasta:null},{hasta:{gt:at}}],rel_rol_id:{codigo:'SUPER_ADMIN',activo:true}}}))throw Error('Operador debe ser superadministrador');
 await new LocalStorageService().check();
 const path=join(resolve('storage/private'),d.clave_privada),stat=await lstat(path);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.size!==d.tamano_bytes)throw Error('Archivo inválido');
 if(createHash('sha256').update(await readFile(path)).digest('hex')!==hash)throw Error('Hash no coincide');
 await db.$transaction(async t=>{
  const result=await t.documento.updateMany({where:{id,sha256:hash,estado_seguridad:'PENDIENTE',eliminado_en:null},data:{estado_seguridad:'SEGURO'}});
  if(result.count!==1)throw Error('Estado modificado');
  await t.auditoria.create({data:{actor_id:actor,accion:'members.document.local_fixture_review',recurso:'documento',recurso_id:id,resultado:'OK',metadatos:{sha256:hash,modo:'solo fixture revisado; no antivirus'}}});
 });
 console.log('Fixture local habilitado. No equivale a análisis antivirus.');
 }finally{await database.onModuleDestroy();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
