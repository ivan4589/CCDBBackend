import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function configureSwagger(app: INestApplication) {
  const swagger = new DocumentBuilder()
    .setTitle('CCDB API')
    .setDescription('Desarrollo local - M01 fase 5')
    .setVersion('0.5.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, () => {
    const doc=SwaggerModule.createDocument(app,swagger);
    const str={type:'string' as const};
    const email={...str,format:'email'};
    const pass={...str,format:'password',minLength:12,maxLength:128};
    const currentPass={...pass,minLength:1};
    const code={...str,pattern:/^[0-9]{6}$/.source};
    const nonce={...str,pattern:/^[A-Za-z0-9_-]{43}$/.source};
    const personal={nombres:str,apellidos:str,fechaNacimiento:{...str,format:'date'},celular:str,aceptaPrivacidad:{type:'boolean' as const}};
    const google={idToken:str,nonce};
    const routes=[
      ['register','Registro público',{correo:email,...personal,contrasena:pass},[]],
      ['verify-email','Verificación OTP',{correo:email,codigo:code},[]],
      ['resend','Reenviar OTP',{correo:email},[]],
      ['forgot-password','Solicitar recuperación',{correo:email},[]],
      ['reset-password','Restablecer contraseña',{correo:email,codigo:code,contrasena:pass},[]],
      ['login','Iniciar sesión',{correo:email,contrasena:currentPass,recordar:{type:'boolean' as const},segundoFactor:str},['recordar','segundoFactor']],
      ['refresh','Rotar tokens',{refreshToken:nonce},[]],
      ['logout','Cerrar sesión',{},[]],
      ['sessions/revoke','Revocar sesión',{id:{...str,format:'uuid'}},[]],
      ['change-password','Cambiar contraseña',{actual:currentPass,nueva:pass},[]],
      ['totp/enroll','Configurar TOTP',{contrasena:currentPass},[]],
      ['totp/confirm','Confirmar TOTP',{codigo:code},[]],
      ['google/challenge','Nonce Google',{},[]],
      ['google/register','Registro Google',{...google,...personal},[]],
      ['google/login','Login Google',{...google,segundoFactor:str},['segundoFactor']],
      ['google/link','Vincular Google',{...google,contrasena:currentPass,segundoFactor:str},['segundoFactor']],
    ] as const;
    const protectedPaths=new Set(['logout','sessions/revoke','change-password','totp/enroll','totp/confirm','google/link','me','sessions']);
    for(const [path,summary,properties,optional] of routes){
      const op=doc.paths['/auth/'+path]?.post;
      if(!op)continue;
      op.summary=summary;op.tags=['Autenticación'];
      if(Object.keys(properties).length)op.requestBody={required:path!=='refresh',content:{'application/json':{schema:{type:'object',properties,required:Object.keys(properties).filter(k=>!(optional as readonly string[]).includes(k)),additionalProperties:false}}}};
      if(path==='refresh')op.description='Bearer/CLI: refreshToken en JSON. Navegador: cookie HttpOnly con Origin y X-CCDB-Client: browser.';
      if(protectedPaths.has(path))op.security=[{bearer:[]}];
      op.responses={...op.responses,'400':{description:'Entrada inválida'},'401':{description:'Credenciales, sesión o segundo factor inválidos'},'403':{description:'Origen no autorizado'},'429':{description:'Límite de solicitudes'}};
    }
    for(const path of ['me','sessions']){
      const op=doc.paths['/auth/'+path]?.get;if(op){op.tags=['Autenticación'];op.summary=path==='me'?'Identidad actual':'Sesiones activas';op.security=[{bearer:[]}];}
    }
    const uuid={type:'string' as const,format:'uuid'};
    const scope={type:'string' as const,enum:['GLOBAL','AREA','INSTITUCION','PROPIO']};
    const grantProps={usuarioId:uuid,elementoId:uuid,alcance:scope,unidadId:uuid,institucionId:uuid,hasta:{...str,format:'date-time'},motivo:str};
    const grantSchema={type:'object' as const,properties:grantProps,required:['usuarioId','elementoId','alcance','motivo'],additionalProperties:false};
    const bodies=[
      ['/rbac/roles','post',{type:'object' as const,properties:{codigo:str,nombre:str,descripcion:str},required:['codigo','nombre']}],
      ['/rbac/roles/{id}','patch',{type:'object' as const,properties:{nombre:str,descripcion:str,activo:{type:'boolean' as const}}}],
      ['/rbac/permissions','post',{type:'object' as const,properties:{codigo:str,recurso:str,accion:str,alcance:scope,descripcion:str},required:['codigo','recurso','accion','alcance']}],
      ['/rbac/roles/{id}/permissions','post',{type:'object' as const,properties:{permisoId:uuid,habilitado:{type:'boolean' as const}},required:['permisoId','habilitado']}],
      ...['roles','permissions'].flatMap(kind=>[
        ['/rbac/grants/'+kind,'post',grantSchema] as const,
        ['/rbac/grants/'+kind+'/bulk','post',{type:'object' as const,properties:{asignaciones:{type:'array' as const,items:grantSchema,minItems:1,maxItems:50}},required:['asignaciones']}] as const,
        ['/rbac/grants/'+kind+'/{id}/revoke','post',{type:'object' as const,properties:{motivo:str},required:['motivo']}] as const,
      ]),
    ] as const;
    for(const [path,method,schema] of bodies){
      const operation=method==='patch'?doc.paths[path]?.patch:doc.paths[path]?.post;
      if(operation)operation.requestBody={required:true,content:{'application/json':{schema:{...schema,required:'required' in schema?[...schema.required]:undefined,additionalProperties:false}}}};
    }
    for(const [path,item] of Object.entries(doc.paths))if(path.startsWith('/rbac/')){
      for(const op of [item.get,item.post,item.patch])if(op){op.tags=['Roles y permisos'];op.security=[{bearer:[]}];op.responses={...op.responses,'401':{description:'Sesión inválida'},'403':{description:'Operación no autorizada'},'409':{description:'Conflicto de asignación'}};}
    }
    for(const [path,item] of Object.entries(doc.paths))if(path.startsWith('/members/')){
      for(const op of [item.get,item.post,item.patch])if(op){op.tags=['Usuarios y organización'];op.security=[{bearer:[]}];op.responses={...op.responses,'400':{description:'Datos inválidos'},'401':{description:'Sesión inválida'},'403':{description:'Operación no autorizada'},'409':{description:'Conflicto de estado'}};}
    }
    const upload=doc.paths['/members/documents/{context}']?.post;
    if(upload)upload.requestBody={required:true,content:{'multipart/form-data':{schema:{type:'object',properties:{file:{type:'string',format:'binary'}},required:['file']}}}};
    return doc;
  });
}
