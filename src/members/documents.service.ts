import { Injectable, ForbiddenException, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { randomUUID, createHash } from 'node:crypto';
import { writeFile, readFile, rm, lstat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { DatabaseService } from '../infrastructure/database.service';
import { LocalStorageService } from '../infrastructure/local-storage.service';
import { RbacService } from '../rbac/rbac.service';
import type { Principal } from '../auth/auth.service';
import type { Documento } from '../generated/prisma/client';
export type Upload={buffer:Buffer;originalname:string;mimetype:string;size:number};
const contexts=['IDENTIDAD','ACREDITACION','AVAL_PARENTAL','POSTULACION','OTRO'];
const select={id:true,nombre_original:true,mime:true,tamano_bytes:true,estado_seguridad:true,contexto:true,creado_en:true} as const;
@Injectable()
export class DocumentsService {
 constructor(private db:DatabaseService,private storage:LocalStorageService,private rbac:RbacService){}
 private path(key:string){
  if(!/^[0-9a-f-]{36}\.pdf$/.test(key))throw new ForbiddenException();
  return join(resolve('storage/private'),key);
 }
 async upload(p:Principal,contexto:string,file?:Upload){
  await this.rbac.require(p,'profile.self',{ownerId:p.user.id});
  if(!contexts.includes(contexto)||!file||!Buffer.isBuffer(file.buffer)||file.buffer.length<16||file.buffer.length>10*1024*1024||file.mimetype!=='application/pdf'||file.buffer.subarray(0,5).toString()!=='%PDF-'||!file.buffer.subarray(-1024).toString('latin1').includes('%%EOF'))throw new BadRequestException('PDF inválido o superior a 10 MiB');
  const name=file.originalname.replace(/[/\\\x00-\x1f\x7f]/g,'_').slice(0,255);
  if(!name.toLowerCase().endsWith('.pdf'))throw new BadRequestException('Extensión PDF requerida');
  await this.storage.check();const db=await this.db.getClient();
  const key=randomUUID()+'.pdf',path=this.path(key);
  await writeFile(path,file.buffer,{flag:'wx',mode:0o600});
  try{return await db.$transaction(async t=>{
   await this.rbac.requireInTransaction(t,p,'profile.self',{ownerId:p.user.id});
   const row=await t.documento.create({data:{propietario_id:p.user.persona_id,cargado_por_id:p.user.id,clave_privada:key,nombre_original:name,mime:'application/pdf',tamano_bytes:file.buffer.length,sha256:createHash('sha256').update(file.buffer).digest('hex'),contexto,estado_seguridad:'PENDIENTE'},select});
   await t.auditoria.create({data:{actor_id:p.user.id,accion:'members.document.upload',recurso:'documento',recurso_id:row.id,resultado:'OK'}});return row;
  });}catch(e){await rm(path,{force:true});throw e;}
 }
 async list(p:Principal){await this.rbac.require(p,'profile.self',{ownerId:p.user.id});return (await this.db.getClient()).documento.findMany({where:{propietario_id:p.user.persona_id,eliminado_en:null},select,orderBy:{creado_en:'desc'}});}
 private async reviewer(p:Principal,d:Documento){
  if(d.propietario_id===p.user.persona_id)throw new ForbiddenException();
  await this.rbac.require(p,d.contexto==='ACREDITACION'?'credentials.verify':'admission.approve');
 }
 async download(p:Principal,id:string){
  const db=await this.db.getClient(),d=await db.documento.findUnique({where:{id}});
  if(!d||d.eliminado_en||d.estado_seguridad!=='SEGURO')throw new NotFoundException('Documento no disponible');
  if(d.propietario_id===p.user.persona_id)await this.rbac.require(p,'profile.self',{ownerId:p.user.id});else await this.reviewer(p,d);
  await this.storage.check();const path=this.path(d.clave_privada),stat=await lstat(path);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size!==d.tamano_bytes)throw new ConflictException('Integridad de archivo inválida');
  const bytes=await readFile(path);
  if(createHash('sha256').update(bytes).digest('hex')!==d.sha256)throw new ConflictException('Integridad de archivo inválida');
  await db.auditoria.create({data:{actor_id:p.user.id,accion:'members.document.download',recurso:'documento',recurso_id:id,resultado:'OK'}});
  return bytes;
 }
 async pending(p:Principal,contexto:string){
  if(!contexts.includes(contexto))throw new BadRequestException();
  await this.rbac.require(p,contexto==='ACREDITACION'?'credentials.verify':'admission.approve');
  return (await this.db.getClient()).documento.findMany({where:{contexto,estado_seguridad:'PENDIENTE',eliminado_en:null},select,orderBy:{creado_en:'asc'},take:100});
 }
 // Only rejection through HTTP. A security scanner/operator must attest clean file outside the API.
 async reject(p:Principal,id:string,reason:string){
  const db=await this.db.getClient();return db.$transaction(async t=>{
   const d=await t.documento.findUnique({where:{id}});if(!d||d.eliminado_en)throw new NotFoundException();
   if(d.propietario_id===p.user.persona_id)throw new ForbiddenException();
   await this.rbac.requireInTransaction(t,p,d.contexto==='ACREDITACION'?'credentials.verify':'admission.approve');
   const row=await t.documento.update({where:{id},data:{estado_seguridad:'RECHAZADO'},select});
   await t.acreditacionProfesional.updateMany({where:{documento_id:id,estado:'VERIFICADO'},data:{estado:'REVOCADO'}});
   await t.autorizacionParental.updateMany({where:{evidencia_id:id,estado:'VERIFICADO'},data:{estado:'REVOCADO',revocado_en:new Date()}});
   await t.auditoria.create({data:{actor_id:p.user.id,accion:'members.document.reject',recurso:'documento',recurso_id:id,resultado:'OK',metadatos:{motivo:reason}}});return row;
  });
 }
}
