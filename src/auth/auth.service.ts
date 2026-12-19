import { Injectable, UnauthorizedException, BadRequestException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID, randomBytes } from 'node:crypto';
import type { Prisma, Usuario } from '../generated/prisma/client';
import { DatabaseService } from '../infrastructure/database.service';
import { AuthMailService } from './mail.service';
import { digest,equal,otp,opaque,key,seal,unseal,base32,matchTotp } from './crypto';
import type { RegisterDto, LoginDto, GoogleRegisterDto } from './dto';

type Tx=Prisma.TransactionClient;
type Purpose='VERIFICAR_CORREO'|'RECUPERAR_CONTRASENA';
export type Principal={user:Usuario;sessionId:string;familyId:string;roles:string[];limited:boolean};
const denied=()=>new UnauthorizedException('Credenciales o sesión no válidas');
const now=()=>new Date();
const later=(ms:number)=>new Date(Date.now()+ms);
const normalized=(s:string)=>s.trim().toLowerCase();

@Injectable()
export class AuthService {
  constructor(private db:DatabaseService,private mail:AuthMailService){}
  private async argon(){return import('argon2');}
  private async hash(p:string){const a=await this.argon();return a.hash(p,{type:a.argon2id,memoryCost:65536,timeCost:3,parallelism:1});}
  private async verify(hash:string|null,p:string){
    const a=await this.argon();
    if(!hash){await this.hash(p);return false;}
    return a.verify(hash,p).catch(()=>false);
  }
  private async tx<T>(fn:(t:Tx)=>Promise<T>):Promise<T>{
    const db=await this.db.getClient();
    return db.$transaction(fn,{timeout:15000});
  }
  private async lock(t:Tx,id:string){await t.$queryRaw`SELECT id FROM usuario WHERE id=CAST(${id} AS uuid) FOR UPDATE`;}
  private async audit(t:Tx,action:string,user:string|null,result='OK'){
    await t.auditoria.create({data:{actor_id:user,accion:action,recurso:'autenticacion',recurso_id:user,resultado:result}});
  }
  private checkKeys(){const keys=['JWT_ACCESS_SECRET','AUTH_DIGEST_KEY','AUTH_TOTP_KEY'].map(key);if(new Set(keys.map(k=>k.toString('hex'))).size!==keys.length)throw new ServiceUnavailableException('Claves de autenticación deben ser independientes');}
  private async roles(t:Tx,id:string){
    const grants=await t.usuarioRol.findMany({where:{usuario_id:id,revocado_en:null,desde:{lte:now()},OR:[{hasta:null},{hasta:{gt:now()}}],rel_rol_id:{activo:true}},include:{rel_rol_id:true}});
    return [...new Set(grants.map(x=>x.rel_rol_id.codigo))];
  }
  private async policy(t:Tx,id:string){
    const roles=await this.roles(t,id), policy=await t.politicaSeguridadUsuario.findUnique({where:{usuario_id:id}});
    const admin=roles.some(r=>['SUPER_ADMIN','ADMIN','INSTITUTION_REP'].includes(r));
    const sensitiveRole=await t.usuarioRol.findFirst({where:{usuario_id:id,revocado_en:null,desde:{lte:now()},OR:[{hasta:null},{hasta:{gt:now()}}],rel_rol_id:{activo:true,back_rol_permiso_rol_id:{some:{rel_permiso_id:{activo:true,sensible:true}}}}}});
    const sensitive=await t.usuarioPermiso.findFirst({where:{usuario_id:id,revocado_en:null,desde:{lte:now()},OR:[{hasta:null},{hasta:{gt:now()}}],rel_permiso_id:{activo:true,sensible:true}}});
    return {roles,admin,required:admin||!!policy?.mfa_requerido||!!sensitive||!!sensitiveRole,idle:Math.min(admin?30:1440,policy?.inactividad_minutos??1440),max:Math.min(admin?480:43200,policy?.duracion_maxima_minutos??43200)};
  }
  private async issueOtp(t:Tx,id:string,email:string,purpose:Purpose){
    const recent=await t.codigoOTP.findFirst({where:{usuario_id:id,finalidad:purpose,creado_en:{gt:later(-60000)}}});
    if(recent)return null;
    await t.codigoOTP.updateMany({where:{usuario_id:id,finalidad:purpose,consumido_en:null,revocado_en:null},data:{revocado_en:now()}});
    const code=otp(), oid=randomUUID();
    await t.codigoOTP.create({data:{id:oid,usuario_id:id,finalidad:purpose,destino_correo:email,digest:digest('otp',oid+':'+code),expira_en:later(600000)}});
    return code;
  }
  private async deliver(email:string,code:string|null,purpose:Purpose){
    if(!code)return;
    try{await this.mail.sendCode(email,code,purpose);}catch{throw new ServiceUnavailableException('No fue posible enviar el correo de prueba. Reintente después de un minuto.');}
  }
  async register(d:RegisterDto){
    this.checkKeys();
    const birth=new Date(d.fechaNacimiento+'T00:00:00Z');
    if(!Number.isFinite(birth.getTime())||birth.toISOString().slice(0,10)!==d.fechaNacimiento)throw new BadRequestException('Fecha inválida');
    const limit=new Date();limit.setUTCFullYear(limit.getUTCFullYear()-13);
    if(birth>limit||!d.nombres.trim()||!d.apellidos.trim())throw new BadRequestException('Datos inválidos o edad menor de 13 años');
    const email=normalized(d.correo),hash=await this.hash(d.contrasena);
    let code:string|null=null;
    try{code=await this.tx(async t=>{
      if(await t.usuario.findUnique({where:{correo:email}}))return null;
      const p=await t.persona.create({data:{nombres:d.nombres.trim(),apellidos:d.apellidos.trim(),celular:d.celular,fecha_nacimiento:birth}});
      const u=await t.usuario.create({data:{persona_id:p.id,correo:email,contrasena_hash:hash}});
      const role=await t.rol.findUniqueOrThrow({where:{codigo:'EXTERNAL_USER'}});
      await t.usuarioRol.create({data:{usuario_id:u.id,rol_id:role.id,alcance:'PROPIO',origen:'REGISTRO_PUBLICO'}});
      await t.consentimiento.create({data:{persona_id:p.id,actor_persona_id:p.id,finalidad:'PRIVACIDAD_CUENTA',version_politica:'dev-v1'}});
      await this.audit(t,'auth.register',u.id);
      return this.issueOtp(t,u.id,email,'VERIFICAR_CORREO');
    });}catch(e){if((e as {code?:string}).code!=='P2002')throw e;}
    await this.deliver(email,code,'VERIFICAR_CORREO');
    return {mensaje:'Si corresponde, se enviará un código al correo indicado.'};
  }
  async requestCode(email:string,purpose:Purpose){
    this.checkKeys();email=normalized(email);
    const code=await this.tx(async t=>{
      const u=await t.usuario.findUnique({where:{correo:email}});if(!u)return null;
      await this.lock(t,u.id);
      const fresh=await t.usuario.findUniqueOrThrow({where:{id:u.id}});
      if(purpose==='VERIFICAR_CORREO'?fresh.estado!=='PENDIENTE_VERIFICACION':!['ACTIVO','BLOQUEADO'].includes(fresh.estado))return null;
      return this.issueOtp(t,u.id,email,purpose);
    });
    await this.deliver(email,code,purpose);
    return {mensaje:'Si corresponde, se enviará un código al correo indicado.'};
  }
  async consume(email:string,code:string,purpose:Purpose,password?:string){
    this.checkKeys();email=normalized(email);
    const hash=password?await this.hash(password):undefined;
    const ok=await this.tx(async t=>{
      const u=await t.usuario.findUnique({where:{correo:email}});if(!u)return false;
      await this.lock(t,u.id);
      const fresh=await t.usuario.findUniqueOrThrow({where:{id:u.id}});
      if(purpose==='VERIFICAR_CORREO'?fresh.estado!=='PENDIENTE_VERIFICACION':!['ACTIVO','BLOQUEADO'].includes(fresh.estado))return false;
      const o=await t.codigoOTP.findFirst({where:{usuario_id:u.id,finalidad:purpose,destino_correo:email,consumido_en:null,revocado_en:null,expira_en:{gt:now()},intentos:{lt:5}},orderBy:{creado_en:'desc'}});
      if(!o)return false;
      if(!equal(o.digest,digest('otp',o.id+':'+code))){
        await t.codigoOTP.update({where:{id:o.id},data:{intentos:{increment:1}}});await this.audit(t,'auth.otp',u.id,'DENIED');return false;
      }
      await t.codigoOTP.update({where:{id:o.id},data:{consumido_en:now()}});
      if(purpose==='VERIFICAR_CORREO'){
        await t.usuario.update({where:{id:u.id},data:{estado:'ACTIVO',correo_verificado_en:now()}});
        await t.historialEstadoUsuario.create({data:{usuario_id:u.id,estado_anterior:fresh.estado,estado_nuevo:'ACTIVO',motivo:'Correo verificado',automatico:true}});
      }else{
        await t.usuario.update({where:{id:u.id},data:{contrasena_hash:hash}});
        await t.sesionUsuario.updateMany({where:{usuario_id:u.id,revocado_en:null},data:{revocado_en:now()}});
      }
      await this.audit(t,'auth.'+purpose,u.id);return true;
    });
    if(!ok)throw denied();return {ok:true};
  }
  private async access(user:string,session:string){
    const {JwtService}=await import('@nestjs/jwt');
    return new JwtService().signAsync({sub:user,sid:session},{secret:key('JWT_ACCESS_SECRET'),algorithm:'HS256',issuer:'ccdb',audience:'ccdb-api',expiresIn:900});
  }
  private async claims(token:string){
    try{
      if(token.length>2048)throw denied();
      const {JwtService}=await import('@nestjs/jwt');
      const p=await new JwtService().verifyAsync<{sub:string;sid:string;exp:number}>(token,{secret:key('JWT_ACCESS_SECRET'),algorithms:['HS256'],issuer:'ccdb',audience:'ccdb-api'});
      const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if(!Number.isInteger(p.exp)||typeof p.sub!=='string'||typeof p.sid!=='string'||!uuid.test(p.sub)||!uuid.test(p.sid))throw denied();
      return p;
    }catch{throw denied();}
  }
  private async factor(t:Tx,id:string,code?:string){
    const f=await t.factorTOTP.findFirst({where:{usuario_id:id,revocado_en:null,verificado_en:{not:null}}});
    if(!f)return {exists:false,valid:false};
    if(!code)return {exists:true,valid:false};
    const step=matchTotp(unseal(f.secreto_cifrado,id),code,f.ultimo_paso);
    if(step!==null){await t.factorTOTP.update({where:{id:f.id},data:{ultimo_paso:step}});return {exists:true,valid:true};}
    const used=await t.codigoRecuperacionMFA.updateMany({where:{usuario_id:id,digest:digest('recovery',id+':'+code),consumido_en:null,revocado_en:null},data:{consumido_en:now()}});
    return {exists:true,valid:used.count===1};
  }
  private async newSession(t:Tx,u:Usuario,verified:boolean,remember:boolean){
    const policy=await this.policy(t,u.id), refresh=opaque(), end=later(Math.min(policy.max,remember?43200:10080)*60000);
    const s=await t.sesionUsuario.create({data:{usuario_id:u.id,refresh_hash:digest('refresh',refresh),familia_id:randomUUID(),expira_en:end,mfa_verificado_en:verified?now():null}});
    await this.audit(t,'auth.login',u.id);
    return {accessToken:await this.access(u.id,s.id),refreshToken:refresh,expiresIn:900,mfaEnrollmentRequired:policy.required&&!verified,roles:policy.roles};
  }
  private async failure(t:Tx,u:Usuario){
    await this.audit(t,'auth.login',u.id,'DENIED');
    const last=await t.auditoria.findFirst({where:{actor_id:u.id,accion:{in:['auth.login','auth.unlock']},resultado:'OK'},orderBy:{creado_en:'desc'}});
    const since=new Date(Math.max(Date.now()-900000,last?.creado_en.getTime()??0));
    const count=await t.auditoria.count({where:{actor_id:u.id,accion:'auth.login',resultado:'DENIED',creado_en:{gte:since}}});
    if(count>=5&&u.estado==='ACTIVO'){
      await t.usuario.update({where:{id:u.id},data:{estado:'BLOQUEADO',bloqueado_hasta:later(900000)}});
      await t.historialEstadoUsuario.create({data:{usuario_id:u.id,estado_anterior:'ACTIVO',estado_nuevo:'BLOQUEADO',motivo:'Intentos fallidos',automatico:true}});
      await t.sesionUsuario.updateMany({where:{usuario_id:u.id,revocado_en:null},data:{revocado_en:now()}});
    }
  }
  async login(d:LoginDto){
    this.checkKeys();
    const db=await this.db.getClient(),u=await db.usuario.findUnique({where:{correo:normalized(d.correo)}});
    const valid=await this.verify(u?.contrasena_hash??null,d.contrasena);
    if(!u)throw denied();
    const result=await this.tx(async t=>{
      await this.lock(t,u.id);let fresh=await t.usuario.findUniqueOrThrow({where:{id:u.id}});
      if(fresh.estado==='BLOQUEADO'&&fresh.bloqueado_hasta&&fresh.bloqueado_hasta<=now()){
        fresh=await t.usuario.update({where:{id:u.id},data:{estado:'ACTIVO',bloqueado_hasta:null}});
        await t.historialEstadoUsuario.create({data:{usuario_id:u.id,estado_anterior:'BLOQUEADO',estado_nuevo:'ACTIVO',motivo:'Fin bloqueo temporal',automatico:true}});await this.audit(t,'auth.unlock',u.id);
      }
      if(fresh.estado!=='ACTIVO'||!fresh.correo_verificado_en)return null;
      if(!valid||fresh.contrasena_hash!==u.contrasena_hash){await this.failure(t,fresh);return null;}
      const f=await this.factor(t,u.id,d.segundoFactor);
      if(f.exists&&!f.valid){if(d.segundoFactor){await this.failure(t,fresh);return null;}return {mfaRequired:true};}
      return this.newSession(t,fresh,f.valid,!!d.recordar);
    });
    if(!result)throw denied();return result;
  }
  private async current(t:Tx,user:string,sid:string,allowLimited=false):Promise<Principal>{
    const u=await t.usuario.findUnique({where:{id:user}}),s=await t.sesionUsuario.findUnique({where:{id:sid}});
    if(!u||u.estado!=='ACTIVO'||!u.correo_verificado_en||!s||s.usuario_id!==user||s.revocado_en||s.expira_en<=now())throw denied();
    const p=await this.policy(t,user), root=await t.sesionUsuario.findFirst({where:{familia_id:s.familia_id},orderBy:{creado_en:'asc'}});
    if(Date.now()-s.ultimo_acceso_en.getTime()>p.idle*60000||!root||Date.now()-root.creado_en.getTime()>p.max*60000)throw denied();
    const factor=await t.factorTOTP.findFirst({where:{usuario_id:user,revocado_en:null,verificado_en:{not:null}}});
    const limited=(p.required||!!factor)&&!s.mfa_verificado_en;
    if(limited&&!allowLimited)throw denied();
    return {user:u,sessionId:s.id,familyId:s.familia_id,roles:p.roles,limited};
  }
  async authenticate(token:string,allowLimited=false){
    const c=await this.claims(token);
    return this.tx(async t=>{await this.lock(t,c.sub);const p=await this.current(t,c.sub,c.sid,allowLimited);
      await t.sesionUsuario.update({where:{id:c.sid},data:{ultimo_acceso_en:now()}});return p;});
  }
  async refresh(token:string){
    this.checkKeys();
    const result=await this.tx(async t=>{
      const old=await t.sesionUsuario.findUnique({where:{refresh_hash:digest('refresh',token)}});if(!old)return null;
      await this.lock(t,old.usuario_id);
      const s=await t.sesionUsuario.findUniqueOrThrow({where:{id:old.id}});
      if(s.revocado_en){
        if(s.reemplazada_por_id){await t.sesionUsuario.updateMany({where:{familia_id:s.familia_id,revocado_en:null},data:{revocado_en:now()}});await this.audit(t,'auth.refresh.reuse',s.usuario_id,'DENIED');}
        return null;
      }
      try{await this.current(t,s.usuario_id,s.id,true);}catch{return null;}
      const refresh=opaque(),next=await t.sesionUsuario.create({data:{usuario_id:s.usuario_id,familia_id:s.familia_id,refresh_hash:digest('refresh',refresh),expira_en:s.expira_en,mfa_verificado_en:s.mfa_verificado_en}});
      await t.sesionUsuario.update({where:{id:s.id},data:{revocado_en:now(),reemplazada_por_id:next.id}});
      await this.audit(t,'auth.refresh',s.usuario_id);
      return {accessToken:await this.access(s.usuario_id,next.id),refreshToken:refresh,expiresIn:900};
    });if(!result)throw denied();return result;
  }
  async googleRegister(subject:string,email:string,d:GoogleRegisterDto){
    this.checkKeys();email=normalized(email);
    const birth=new Date(d.fechaNacimiento+'T00:00:00Z');
    const limit=new Date();limit.setUTCFullYear(limit.getUTCFullYear()-13);
    if(!Number.isFinite(birth.getTime())||birth.toISOString().slice(0,10)!==d.fechaNacimiento||birth>limit||!d.nombres.trim()||!d.apellidos.trim())throw new BadRequestException('Datos inválidos o edad menor de 13 años');
    // All new Google accounts verify mailbox ownership locally; never merge existing accounts.
    let code:string|null;
    try{code=await this.tx(async t=>{
      if(await t.usuario.findUnique({where:{correo:email}})||await t.identidadOAuth.findUnique({where:{proveedor_subject:{proveedor:'google',subject}}}))throw new ConflictException('Cuenta existente: iniciar sesión y vincular explícitamente');
      const p=await t.persona.create({data:{nombres:d.nombres.trim(),apellidos:d.apellidos.trim(),celular:d.celular,fecha_nacimiento:birth}});
      const u=await t.usuario.create({data:{persona_id:p.id,correo:email}});
      const role=await t.rol.findUniqueOrThrow({where:{codigo:'EXTERNAL_USER'}});
      await t.usuarioRol.create({data:{usuario_id:u.id,rol_id:role.id,alcance:'PROPIO',origen:'REGISTRO_PUBLICO'}});
      await t.identidadOAuth.create({data:{usuario_id:u.id,proveedor:'google',subject}});
      await t.consentimiento.create({data:{persona_id:p.id,actor_persona_id:p.id,finalidad:'PRIVACIDAD_CUENTA',version_politica:'dev-v1'}});
      await this.audit(t,'auth.google.register',u.id);
      return this.issueOtp(t,u.id,email,'VERIFICAR_CORREO');
    });}catch(e){if((e as {code?:string}).code==='P2002')throw new ConflictException('Cuenta existente: iniciar sesión y vincular explícitamente');throw e;}
    await this.deliver(email,code,'VERIFICAR_CORREO');
    return {mensaje:'Verifica tu correo para activar la cuenta.'};
  }
  async googleLogin(subject:string,email:string,secondFactor?:string){
    this.checkKeys();
    const result=await this.tx(async t=>{
      const identity=await t.identidadOAuth.findUnique({where:{proveedor_subject:{proveedor:'google',subject}}});
      if(!identity)return null;
      await this.lock(t,identity.usuario_id);
      let u=await t.usuario.findUniqueOrThrow({where:{id:identity.usuario_id}});
      if(u.estado==='BLOQUEADO'&&u.bloqueado_hasta&&u.bloqueado_hasta<=now()){
        u=await t.usuario.update({where:{id:u.id},data:{estado:'ACTIVO',bloqueado_hasta:null}});
        await t.historialEstadoUsuario.create({data:{usuario_id:u.id,estado_anterior:'BLOQUEADO',estado_nuevo:'ACTIVO',motivo:'Fin bloqueo temporal',automatico:true}});
        await this.audit(t,'auth.unlock',u.id);
      }
      if(u.estado!=='ACTIVO'||!u.correo_verificado_en||u.correo!==normalized(email))return null;
      const f=await this.factor(t,u.id,secondFactor);
      if(f.exists&&!f.valid){if(secondFactor){await this.failure(t,u);return null;}return {mfaRequired:true};}
      return this.newSession(t,u,f.valid,false);
    });if(!result)throw denied();return result;
  }
  async linkGoogle(p:Principal,subject:string,email:string,password:string){
    if(p.user.correo!==normalized(email)||!await this.verify(p.user.contrasena_hash,password))throw denied();
    return this.tx(async t=>{
      await this.lock(t,p.user.id);const fresh=await this.current(t,p.user.id,p.sessionId);
      if(fresh.user.contrasena_hash!==p.user.contrasena_hash||fresh.user.correo!==normalized(email))throw denied();
      const old=await t.identidadOAuth.findFirst({where:{usuario_id:p.user.id,proveedor:'google'}});
      if(old){if(old.subject!==subject)throw new ConflictException('Identidad ya vinculada');return {ok:true};}
      try{await t.identidadOAuth.create({data:{usuario_id:p.user.id,proveedor:'google',subject}});}catch(e){if((e as {code?:string}).code==='P2002')throw new ConflictException('Identidad no disponible');throw e;}
      await this.audit(t,'auth.google.link',p.user.id);return {ok:true};
    });
  }
  async me(p:Principal){return {id:p.user.id,correo:p.user.correo,personaId:p.user.persona_id,roles:p.roles,expedienteCompleto:p.user.expediente_completo,mfaEnrollmentRequired:p.limited};}
  async sessions(p:Principal){
    const db=await this.db.getClient();return db.sesionUsuario.findMany({where:{usuario_id:p.user.id,revocado_en:null,expira_en:{gt:now()}},select:{id:true,creado_en:true,ultimo_acceso_en:true,expira_en:true,mfa_verificado_en:true}});
  }
  async revoke(p:Principal,id:string){
    return this.tx(async t=>{await this.lock(t,p.user.id);await this.current(t,p.user.id,p.sessionId,true);
      const s=await t.sesionUsuario.findFirst({where:{id,usuario_id:p.user.id}});if(!s)throw denied();
      await t.sesionUsuario.updateMany({where:{familia_id:s.familia_id,usuario_id:p.user.id,revocado_en:null},data:{revocado_en:now()}});await this.audit(t,'auth.revoke',p.user.id);return {ok:true};});
  }
  async change(p:Principal,old:string,next:string){
    if(!await this.verify(p.user.contrasena_hash,old))throw denied();const hash=await this.hash(next);
    return this.tx(async t=>{await this.lock(t,p.user.id);const current=await this.current(t,p.user.id,p.sessionId);
      if(current.user.contrasena_hash!==p.user.contrasena_hash)throw denied();
      await t.usuario.update({where:{id:p.user.id},data:{contrasena_hash:hash}});
      await t.sesionUsuario.updateMany({where:{usuario_id:p.user.id,revocado_en:null},data:{revocado_en:now()}});await this.audit(t,'auth.password.change',p.user.id);return {ok:true};});
  }
  async enroll(p:Principal,password:string){
    if(!await this.verify(p.user.contrasena_hash,password))throw denied();
    return this.tx(async t=>{await this.lock(t,p.user.id);const fresh=await this.current(t,p.user.id,p.sessionId,true);
      if(fresh.user.contrasena_hash!==p.user.contrasena_hash)throw denied();
      const old=await t.factorTOTP.findFirst({where:{usuario_id:p.user.id,revocado_en:null}});
      if(old?.verificado_en)throw new ConflictException('Segundo factor ya configurado');
      if(old)await t.factorTOTP.update({where:{id:old.id},data:{revocado_en:now()}});
      const secret=randomBytes(20),encoded=base32(secret);
      await t.factorTOTP.create({data:{usuario_id:p.user.id,secreto_cifrado:new Uint8Array(seal(secret,p.user.id)),version_clave:'v1'}});
      await this.audit(t,'auth.totp.enroll',p.user.id);
      return {secret:encoded,uri:'otpauth://totp/'+encodeURIComponent('CCDB:'+p.user.correo)+'?secret='+encoded+'&issuer=CCDB&digits=6&period=30'};
    });
  }
  async confirmFactor(p:Principal,code:string){
    const result=await this.tx(async t=>{await this.lock(t,p.user.id);await this.current(t,p.user.id,p.sessionId,true);
      const f=await t.factorTOTP.findFirst({where:{usuario_id:p.user.id,revocado_en:null,verificado_en:null}});if(!f)return null;
      const step=matchTotp(unseal(f.secreto_cifrado,p.user.id),code,null);if(step===null){await this.failure(t,p.user);return null;}
      await t.factorTOTP.update({where:{id:f.id},data:{verificado_en:now(),ultimo_paso:step}});
      await t.codigoRecuperacionMFA.updateMany({where:{usuario_id:p.user.id,revocado_en:null},data:{revocado_en:now()}});
      const codes=Array.from({length:10},()=>randomBytes(16).toString('hex'));
      await t.codigoRecuperacionMFA.createMany({data:codes.map(c=>({usuario_id:p.user.id,digest:digest('recovery',p.user.id+':'+c)}))});
      await t.sesionUsuario.updateMany({where:{usuario_id:p.user.id,id:{not:p.sessionId},revocado_en:null},data:{revocado_en:now()}});
      await t.sesionUsuario.update({where:{id:p.sessionId},data:{mfa_verificado_en:now()}});
      await this.audit(t,'auth.totp.confirm',p.user.id);return {recoveryCodes:codes};
    });if(!result)throw denied();return result;
  }
}
