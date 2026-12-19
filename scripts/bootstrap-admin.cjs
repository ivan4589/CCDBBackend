// Local-only, one-time bootstrap; run after build. No default password.
require('dotenv/config');
const {validateLocalEnvironment}=require('../dist/config/local-environment.js');
const {DatabaseService}=require('../dist/infrastructure/database.service.js');
const readline=require('node:readline/promises');
const {Writable}=require('node:stream');
async function main(){
  validateLocalEnvironment(process.env);
  const args=process.argv.slice(2);
  if(args.length!==4||!args[0].includes('@')||!/^\d{4}-\d{2}-\d{2}$/.test(args[3]))throw new Error('Uso: node scripts/bootstrap-admin.cjs correo nombres apellidos AAAA-MM-DD');
  const [email,nombres,apellidos,birth]=args;
  const fecha=new Date(birth+'T00:00:00Z'), limit=new Date();limit.setUTCFullYear(limit.getUTCFullYear()-18);
  if(!Number.isFinite(fecha.getTime())||fecha.toISOString().slice(0,10)!==birth||fecha>limit)throw new Error('Administrador debe ser mayor de edad');
  if(!process.stdin.isTTY)throw new Error('Se requiere terminal interactiva');
  const muted=new Writable({write(_chunk,_encoding,callback){callback();}});
  const rl=readline.createInterface({input:process.stdin,output:muted,terminal:true});
  let password,confirm;
  try{process.stdout.write('Contraseña (no visible): ');password=await rl.question('');process.stdout.write('\nConfirmar: ');confirm=await rl.question('');process.stdout.write('\n');}finally{rl.close();}
  if(password!==confirm||password.length<12||password.length>128)throw new Error('Contraseña inválida');
  const argon=await import('argon2'), hash=await argon.hash(password,{type:argon.argon2id,memoryCost:65536,timeCost:3,parallelism:1});
  const db=new DatabaseService();
  try{
    const client=await db.getClient();
    await client.$transaction(async t=>{
      await t.$queryRawUnsafe('SELECT pg_advisory_xact_lock(12003)::text');
      const role=await t.rol.findUniqueOrThrow({where:{codigo:'SUPER_ADMIN'}});
      if(await t.usuarioRol.count({where:{rol_id:role.id}}))throw new Error('Bootstrap ya realizado');
      const p=await t.persona.create({data:{nombres,apellidos,fecha_nacimiento:fecha}});
      const u=await t.usuario.create({data:{persona_id:p.id,correo:email.trim().toLowerCase(),contrasena_hash:hash,estado:'PENDIENTE_VERIFICACION'}});
      await t.usuarioRol.create({data:{usuario_id:u.id,rol_id:role.id,alcance:'GLOBAL',origen:'ADMINISTRATIVO',asignado_por_id:u.id,motivo:'Bootstrap local autorizado'}});
      await t.auditoria.create({data:{actor_id:u.id,accion:'auth.bootstrap',recurso:'autenticacion',recurso_id:u.id,resultado:'OK'}});
    });
    console.log('Cuenta inicial creada; verificar correo con /auth/resend y configurar TOTP. No se concede cargo Director.');
  }finally{await db.onModuleDestroy();}
}
main().catch(()=>{console.error('No se pudo crear el administrador. Compruebe datos, credenciales y que no exista otro superadministrador.');process.exitCode=1;});
