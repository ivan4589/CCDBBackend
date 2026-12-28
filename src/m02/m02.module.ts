import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { IsISO8601, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import { AuthGuard, type AuthRequest } from '../auth/auth-guard';
import { AuthModule } from '../auth/auth.module';
import type { Principal } from '../auth/auth.service';
import { InfrastructureModule } from '../infrastructure/infrastructure.module';
import { DatabaseService } from '../infrastructure/database.service';
import { RbacModule } from '../rbac/rbac.module';
import { RbacService } from '../rbac/rbac.service';
import type { Prisma } from '../generated/prisma/client';

class ProgramDto {
 @IsUUID() unidad_id!: string;
 @IsString() @Length(1,180) nombre!: string;
 @IsOptional() @IsString() @Length(1,4000) descripcion?: string;
}
class ProgramTransitionDto {
 @IsIn(['EN_REVISION','APROBADO','ACTIVO','SUSPENDIDO','FINALIZADO','CANCELADO','BORRADOR']) estado!: string;
 @IsString() @Length(5,1000) motivo!: string;
}
class ParticipationDto {
 @IsUUID() persona_id!: string;
 @IsUUID() unidad_id!: string;
 @IsUUID() responsable_id!: string;
 @IsIn(['RH_VOL','RH_PRA','RH_MOD']) modalidad!: string;
 @IsISO8601({strict:true}) desde!: string;
 @IsOptional() @IsISO8601({strict:true}) hasta?: string;
 @IsOptional() @IsInt() @Min(0) horas_requeridas?: number;
 @IsString() @Length(5,1000) motivo!: string;
}
type Tx = Prisma.TransactionClient;
const missing = () => new NotFoundException('Recurso no encontrado');
const denied = () => new ForbiddenException('Operación no autorizada');
export const programTransitions: Record<string,readonly string[]> = {
 BORRADOR:['EN_REVISION'], EN_REVISION:['BORRADOR','APROBADO','CANCELADO'],
 APROBADO:['ACTIVO','CANCELADO'], ACTIVO:['SUSPENDIDO','FINALIZADO'],
 SUSPENDIDO:['ACTIVO','FINALIZADO'], FINALIZADO:[], CANCELADO:[]
};
@Injectable()
export class M02Service {
 constructor(private db: DatabaseService, private rbac: RbacService) {}
 private async allow(p:Principal, code:string, unitId:string, t?:Tx) {
   const require = (c:string,ctx:{}={}) => t ? this.rbac.requireInTransaction(t,p,c,ctx) : this.rbac.require(p,c,ctx);
   for(const [c,ctx] of [[code+'.global',{}],[code+'.area',{unitId}],['admission.approve',{}]] as const) {
     try { await require(c,ctx); return; } catch(e) { if(!(e instanceof ForbiddenException)) throw e; }
   }
   throw denied();
 }
 private async write<T>(p:Principal, action:string, fn:(t:Tx)=>Promise<T>) {
   const db=await this.db.getClient();
   try {
     return await db.$transaction(async t=>{
       await t.$queryRaw`SELECT pg_advisory_xact_lock(12004)::text`;
       const s=await t.sesionUsuario.findUnique({where:{id:p.sessionId}});
       if(!s?.mfa_verificado_en) throw denied();
       return fn(t);
     },{timeout:15000});
   } catch(e) {
     if(e instanceof ForbiddenException) await db.auditoria.create({data:{actor_id:p.user.id,accion:action,recurso:'m02',resultado:'DENIED'}});
     if((e as {code?:string}).code==='P2002') throw new ConflictException('Registro duplicado');
     throw e;
   }
 }
 private async event(t:Tx,p:Principal,tipo:string,id:string,datos:Prisma.InputJsonObject,participacion_id?:string) {
   await t.m02Evento.create({data:{actor_id:p.user.id,tipo,recurso_id:id,datos,participacion_id}});
   await t.auditoria.create({data:{actor_id:p.user.id,accion:'m02.'+tipo,recurso:'m02',recurso_id:id,resultado:'OK'}});
 }
 private async unit(t:Tx,id:string) {
   const u=await t.unidadOrganizacional.findUnique({where:{id}});
   if(!u?.activo||!['AREA','UNIDAD'].includes(u.tipo)) throw new BadRequestException('Área o unidad no elegible');
   return u;
 }
 async createProgram(p:Principal,d:ProgramDto) {
   return this.write(p,'program.create',async t=>{
     await this.unit(t,d.unidad_id);
     await this.allow(p,'m02.program.write',d.unidad_id,t);
     if(!d.nombre.trim()) throw new BadRequestException('Nombre requerido');
     const row=await t.m02Programa.create({data:{...d,nombre:d.nombre.trim(),creado_por_id:p.user.id}});
     await this.event(t,p,'program.create',row.id,{estado:row.estado});
     return row;
   });
 }
 async transitionProgram(p:Principal,id:string,d:ProgramTransitionDto) {
   return this.write(p,'program.transition',async t=>{
     const row=await t.m02Programa.findUnique({where:{id}});
     if(!row) throw missing();
     if(d.estado==='EN_REVISION') await this.allow(p,'m02.program.write',row.unidad_id,t);
     else await this.rbac.requireInTransaction(t,p,'admission.approve');
     if(!programTransitions[row.estado]?.includes(d.estado)) throw new ConflictException('Transición no permitida');
     if(d.estado==='APROBADO'&&row.creado_por_id===p.user.id) throw denied();
     const next=await t.m02Programa.update({where:{id},data:{estado:d.estado,publicado:false}});
     await this.event(t,p,'program.transition',id,{anterior:row.estado,nuevo:d.estado,motivo:d.motivo});
     return next;
   });
 }
 async programs(p:Principal) {
   await this.rbac.require(p,'profile.self',{ownerId:p.user.id});
   const db=await this.db.getClient();
   const rows=await db.m02Programa.findMany({orderBy:{creado_en:'desc'},take:100});
   const visible=[];
   for(const row of rows) {
     try { await this.allow(p,'m02.program.read',row.unidad_id); visible.push(row); }
     catch(e) { if(!(e instanceof ForbiddenException)) throw e; }
   }
   return visible;
 }
 async prepareParticipation(p:Principal,d:ParticipationDto) {
   return this.write(p,'participation.prepare',async t=>{
     await this.unit(t,d.unidad_id);
     await this.allow(p,'m02.participation.write',d.unidad_id,t);
     const person=await t.persona.findUnique({where:{id:d.persona_id}});
     const responsible=await t.persona.findUnique({where:{id:d.responsable_id}});
     const modality=await t.unidadOrganizacional.findUnique({where:{codigo:d.modalidad}});
     if(!person||!responsible||!modality?.activo||person.id===responsible.id) throw new BadRequestException('Participante, responsable o modalidad inválidos');
     const desde=new Date(d.desde),hasta=d.hasta?new Date(d.hasta):null;
     if((hasta&&hasta<=desde)||(d.modalidad!=='RH_VOL'&&!hasta)) throw new BadRequestException('Periodo inválido');
     const row=await t.m02Participacion.create({data:{persona_id:person.id,responsable_id:responsible.id,unidad_id:d.unidad_id,modalidad_id:modality.id,desde,hasta,horas_requeridas:d.horas_requeridas,motivo:d.motivo,creado_por_id:p.user.id}});
     await this.event(t,p,'participation.prepare',row.id,{estado:'PENDIENTE'},row.id);
     return row;
   });
 }
 async own(p:Principal) {
   await this.rbac.require(p,'profile.self',{ownerId:p.user.id});
   return (await this.db.getClient()).m02Participacion.findMany({where:{persona_id:p.user.persona_id},orderBy:{creado_en:'desc'},include:{rel_modalidad_id:{select:{codigo:true,nombre:true}},rel_unidad_id:{select:{codigo:true,nombre:true}}}});
 }
}
@Controller('m02')
@UseGuards(AuthGuard)
class M02Controller {
 constructor(private readonly m:M02Service) {}
 @Get('programs') programs(@Req() r:AuthRequest){return this.m.programs(r.principal!);}
 @Post('programs') create(@Req() r:AuthRequest,@Body() d:ProgramDto){return this.m.createProgram(r.principal!,d);}
 @Post('programs/:id/transition') transition(@Req() r:AuthRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ProgramTransitionDto){return this.m.transitionProgram(r.principal!,id,d);}
 @Post('participations') prepare(@Req() r:AuthRequest,@Body() d:ParticipationDto){return this.m.prepareParticipation(r.principal!,d);}
 @Get('me/participations') own(@Req() r:AuthRequest){return this.m.own(r.principal!);}
}
@Module({imports:[InfrastructureModule,AuthModule,RbacModule],providers:[M02Service],controllers:[M02Controller],exports:[M02Service]})
export class M02Module {}
