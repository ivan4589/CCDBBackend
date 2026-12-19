// Real HTTP/SMTP/DB-backed smoke tests. Only creates unique fictional accounts.
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {totpAt}=require('../dist/auth/crypto.js');
const base='http://127.0.0.1:3000/auth/';
const mail='http://127.0.0.1:8025';
const suffix=randomBytes(8).toString('hex');
const email='m01-test-'+suffix+'@example.invalid';
const email2='m01-other-'+suffix+'@example.invalid';
const password=randomBytes(24).toString('hex'), changed=randomBytes(24).toString('hex'), reset=randomBytes(24).toString('hex');
const origin='http://localhost:5173';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let passed=0;
const loginWindows=new Map();
function ok(condition,label){assert.ok(condition,label);console.log('PASS '+label);passed++;}
async function call(path,body,token,expected=200,extra={}){
  // Do not bypass actual local rate limiting; wait for the fixed window to end.
  if(path==='login'&&body?.correo){
    const current=loginWindows.get(body.correo);
    if(current&&current.count>=10&&Date.now()<current.end)await sleep(current.end-Date.now()+1000);
    const active=loginWindows.get(body.correo);
    if(!active||Date.now()>=active.end)loginWindows.set(body.correo,{count:1,end:Date.now()+61000});
    else active.count++;
  }
  const headers={...extra};
  if(body!==undefined)headers['Content-Type']='application/json';
  if(token)headers.Authorization='Bearer '+token;
  const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000),redirect:'error'});
  assert.equal(r.status,expected,path+' HTTP status');
  const data=await r.json();
  return {data,headers:r.headers};
}
async function codeFor(address,purpose){
  for(let i=0;i<20;i++){
    const r=await fetch(mail+'/api/v1/messages?limit=50',{signal:AbortSignal.timeout(5000)});
    assert.ok(r.ok,'Mailpit messages');
    const {messages}=await r.json();
    for(const m of messages??[]){
      if(!m.To?.some(x=>x.Address===address))continue;
      const full=await fetch(mail+'/api/v1/message/'+encodeURIComponent(m.ID),{signal:AbortSignal.timeout(5000)});
      if(!full.ok)continue;
      const data=await full.json();
      const match=String(data.Text??'').match(new RegExp('Codigo para '+purpose+': ([0-9]{6})'));
      if(match)return match[1];
    }
    await sleep(500);
  }
  throw new Error('No se encontró OTP de la cuenta sintética');
}
const registerBody=(correo,fechaNacimiento='2000-01-01')=>({correo,nombres:'Prueba',apellidos:'Automatizada',fechaNacimiento,celular:'70000000',contrasena:password,aceptaPrivacidad:true});
const login=(correo,contrasena,segundoFactor)=>({correo,contrasena,...(segundoFactor?{segundoFactor}:{})});
function decode32(s){
  let bits=0,v=0,out=[];for(const c of s){const n='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c);assert.ok(n>=0);v=(v<<5)|n;bits+=5;if(bits>=8){out.push((v>>>(bits-8))&255);bits-=8;}}return Buffer.from(out);
}
async function createAccount(address){
  await call('register',registerBody(address));
  const code=await codeFor(address,'VERIFICAR_CORREO');
  await call('login',login(address,password),undefined,401);
  await call('verify-email',{correo:address,codigo:code});
  await call('verify-email',{correo:address,codigo:code},undefined,401);
  return (await call('login',login(address,password))).data;
}
async function main(){
  await call('register',registerBody('minor-'+suffix+'@example.invalid','2020-01-01'),undefined,400);
  ok(true,'Edad mínima');
  let s=await createAccount(email);
  ok(s.roles.includes('EXTERNAL_USER')&&s.expiresIn===900,'Registro, SMTP, OTP de un uso y login externo');
  const previous=s;
  s=(await call('refresh',{refreshToken:s.refreshToken})).data;
  ok(s.refreshToken!==previous.refreshToken,'Rotación refresh');
  await call('me',undefined,previous.accessToken,401);
  await call('refresh',{refreshToken:previous.refreshToken},undefined,401);
  await call('me',undefined,s.accessToken,401);
  ok(true,'Reutilización refresh revoca familia');
  s=(await call('login',login(email,password))).data;
  const other=await createAccount(email2);
  const list=(await call('sessions',undefined,other.accessToken)).data;
  assert.ok(list.length,'Sesión ajena de prueba');
  await call('sessions/revoke',{id:list[0].id},s.accessToken,401);
  await call('me',undefined,other.accessToken);
  ok(true,'Aislamiento de sesiones entre cuentas');
  const extra=(await call('login',login(email,password))).data;
  const own=(await call('sessions',undefined,extra.accessToken)).data;
  const sid=JSON.parse(Buffer.from(s.accessToken.split('.')[1],'base64url')).sid;
  assert.ok(own.some(x=>x.id===sid));
  await call('sessions/revoke',{id:sid},extra.accessToken);
  await call('me',undefined,s.accessToken,401);
  await call('logout',{},extra.accessToken);
  await call('me',undefined,extra.accessToken,401);
  ok(true,'Revocación individual y logout');
  s=(await call('login',login(email,password))).data;
  await call('change-password',{actual:password,nueva:changed},s.accessToken);
  await call('me',undefined,s.accessToken,401);
  await call('login',login(email,password),undefined,401);
  s=(await call('login',login(email,changed))).data;
  ok(true,'Cambio de contraseña y revocación');
  await call('forgot-password',{correo:email});
  const code=await codeFor(email,'RECUPERAR_CONTRASENA');
  await call('reset-password',{correo:email,codigo:code,contrasena:reset});
  await call('reset-password',{correo:email,codigo:code,contrasena:reset},undefined,401);
  await call('me',undefined,s.accessToken,401);
  await call('login',login(email,changed),undefined,401);
  s=(await call('login',login(email,reset))).data;
  ok(true,'Recuperación, OTP de un uso y revocación');
  const enrollment=(await call('totp/enroll',{contrasena:reset},s.accessToken)).data;
  const secret=decode32(enrollment.secret);
  const step=BigInt(Math.floor(Date.now()/30000));
  const confirmation=totpAt(secret,step);
  const factor=(await call('totp/confirm',{codigo:confirmation},s.accessToken)).data;
  ok(factor.recoveryCodes.length===10,'Confirmación TOTP y diez códigos');
  const challenge=(await call('login',login(email,reset))).data;
  ok(challenge.mfaRequired===true&&!challenge.accessToken&&!challenge.refreshToken,'MFA requerido sin entregar tokens');
  await call('login',login(email,reset,confirmation),undefined,401);
  const nextCode=totpAt(secret,step+1n);
  // Wait until next time step (no manipulation of server time).
  while(BigInt(Math.floor(Date.now()/30000))<=step)await sleep(250);
  s=(await call('login',login(email,reset,nextCode))).data;
  ok(!!s.accessToken,'Login TOTP');
  await call('login',login(email,reset,nextCode),undefined,401);
  ok(true,'Rechazo de TOTP reutilizado');
  s=(await call('login',login(email,reset,factor.recoveryCodes[0]))).data;
  ok(!!s.accessToken,'Login con recuperación MFA');
  await call('login',login(email,reset,factor.recoveryCodes[0]),undefined,401);
  ok(true,'Rechazo recuperación reutilizada');
  // Separate account for browser and lock checks, never test against real admin.
  const browserHeaders={'Origin':origin,'X-CCDB-Client':'browser'};
  let browser=await call('login',login(email2,password),undefined,200,browserHeaders);
  function cookieJar(headers){const raw=headers.getSetCookie();assert.equal(raw.length,2);assert.ok(raw.every(x=>/HttpOnly/i.test(x)&&/SameSite=Strict/i.test(x)));return raw.map(x=>x.split(';')[0]).join('; ');}
  let jar=cookieJar(browser.headers);
  ok(!browser.data.accessToken&&!browser.data.refreshToken,'Cookies HttpOnly sin tokens JSON');
  await call('me',undefined,undefined,200,{...browserHeaders,Cookie:jar});
  await call('refresh',{},undefined,403,{Cookie:jar,Origin:'http://evil.example'});
  await call('refresh',{},undefined,403,{Cookie:jar,Origin:origin});
  browser=await call('refresh',{},undefined,200,{...browserHeaders,Cookie:jar});
  jar=cookieJar(browser.headers);
  await call('logout',{},undefined,200,{...browserHeaders,Cookie:jar});
  await call('me',undefined,undefined,401,{...browserHeaders,Cookie:jar});
  ok(true,'CSRF, renovación y logout web');
  for(let i=0;i<5;i++)await call('login',login(email2,'incorrecta-'+suffix),undefined,401);
  await call('login',login(email2,password),undefined,401);
  await call('me',undefined,other.accessToken,401);
  ok(true,'Bloqueo de cinco fallos y revocación');
  console.log('Pruebas funcionales superadas: '+passed+'. Cuentas ficticias retenidas para auditoría: '+email+' y '+email2);
}
main().catch(e=>{console.error('Fallo de prueba: '+e.message);process.exitCode=1;});
