import { Injectable } from '@nestjs/common';

@Injectable()
export class MailHealthService {
  async check(): Promise<void> {
    // Fixed loopback URL; never send email or accept a remote destination here.
    const response = await fetch('http://127.0.0.1:8025/api/v1/info', {
      signal: AbortSignal.timeout(3000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Mailpit unavailable');
    await response.body?.cancel();
  }
}
