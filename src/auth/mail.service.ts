import { Injectable } from '@nestjs/common';
import { validateLocalEnvironment } from '../config/local-environment';

@Injectable()
export class AuthMailService {
  async sendCode(to: string, code: string, purpose: string) {
    validateLocalEnvironment(process.env);
    // Mailpit local injection API; captures messages without an external SMTP relay.
    const response = await fetch('http://127.0.0.1:8025/api/v1/send', {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(5000),
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({From:{Email:'no-reply@ccdb.local',Name:'CCDB'},To:[{Email:to}],Subject:'CCDB - código de seguridad',Text:'Código para '+purpose+': '+code+'. Vence en 10 minutos.'}),
    });
    if(!response.ok) throw new Error('Correo local no disponible');
    await response.body?.cancel();
  }
}
