import { Injectable } from '@nestjs/common';
import { createConnection } from 'node:net';
import { createInterface } from 'node:readline';
import { validateLocalEnvironment } from '../config/local-environment';

@Injectable()
export class AuthMailService {
  async sendCode(to:string,code:string,purpose:string){
    validateLocalEnvironment(process.env);
    if(!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9.-]+$/.test(to)||!/^[0-9]{6}$/.test(code)||!['VERIFICAR_CORREO','RECUPERAR_CONTRASENA'].includes(purpose))throw new Error('Correo inválido');
    const socket=createConnection({host:'127.0.0.1',port:1025});
    socket.setTimeout(5000,()=>socket.destroy(new Error('SMTP timeout')));
    const lines=createInterface({input:socket,crlfDelay:Infinity});
    const iterator=lines[Symbol.asyncIterator]();
    // Prevent an unhandled socket error; readline iterator receives the same error.
    socket.on('error',()=>{});
    const reply=async(expected:number)=>{
      for(let i=0;i<100;i++){
        const line=await iterator.next();
        if(line.done||!line.value.startsWith(String(expected)))throw new Error('SMTP no disponible');
        if(line.value[3]===' ')return;
        if(line.value[3]!=='-')throw new Error('SMTP respuesta inválida');
      }
      throw new Error('SMTP respuesta excesiva');
    };
    const command=async(s:string,n:number)=>{socket.write(s+'\r\n');await reply(n);};
    try{
      await reply(220);
      await command('EHLO ccdb.local',250);
      await command('MAIL FROM:<no-reply@ccdb.local>',250);
      await command('RCPT TO:<'+to+'>',250);
      await command('DATA',354);
      await command('From: CCDB <no-reply@ccdb.local>\r\nTo: '+to+'\r\nSubject: CCDB - codigo de seguridad\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nCodigo para '+purpose+': '+code+'. Vence en 10 minutos.\r\n.',250);
      await command('QUIT',221);
    }finally{lines.close();socket.destroy();}
  }
}
