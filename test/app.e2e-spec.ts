import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/config/configure-app';
import { DatabaseService } from '../src/infrastructure/database.service';
import { LocalStorageService } from '../src/infrastructure/local-storage.service';
import { MailHealthService } from '../src/infrastructure/mail-health.service';

describe('M01 infrastructure (e2e with mocked dependencies)', () => {
  let app: INestApplication<App>;
  const ping = jest.fn();
  const storage = jest.fn();
  const mail = jest.fn();

  beforeEach(async () => {
    ping.mockReset().mockResolvedValue(undefined);
    storage.mockReset().mockResolvedValue(undefined);
    mail.mockReset().mockResolvedValue(undefined);
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService).useValue({ ping })
      .overrideProvider(LocalStorageService).useValue({ check: storage })
      .overrideProvider(MailHealthService).useValue({ check: mail })
      .compile();
    app = moduleFixture.createNestApplication();
    configureApp(app, 'http://localhost:5173');
    await app.init();
  });

  afterEach(async () => { await app.close(); });

  it('keeps the original root endpoint', async () => {
    await request(app.getHttpServer()).get('/').expect(200).expect('Hello World!');
  });
  it('reports liveness without touching the database', async () => {
    await request(app.getHttpServer()).get('/health').expect(200)
      .expect({ status: 'ok', service: 'ccdb-backend' });
    expect(ping).not.toHaveBeenCalled();
  });
  it('reports readiness', async () => {
    await request(app.getHttpServer()).get('/health/ready').expect(200)
      .expect({ status: 'ok', database: 'ok' });
  });
  it('returns 503 without leaking database errors', async () => {
    ping.mockRejectedValue(new Error('secret'));
    const response = await request(app.getHttpServer()).get('/health/ready').expect(503);
    expect(response.text).not.toContain('secret');
  });
  it('checks all local services', async () => {
    await request(app.getHttpServer()).get('/health/infrastructure').expect(200)
      .expect({ status: 'ok', database: 'ok', mailpit: 'ok', storage: 'ok' });
  });
  it('reports mail failure independently', async () => {
    mail.mockRejectedValue(new Error('private detail'));
    const response = await request(app.getHttpServer()).get('/health/infrastructure').expect(503);
    expect(response.body.mailpit).toBe('unavailable');
    expect(response.text).not.toContain('private detail');
  });
  it('sets security headers and allows configured CORS origin', async () => {
    await request(app.getHttpServer()).get('/health')
      .set('Origin', 'http://localhost:5173')
      .expect('Access-Control-Allow-Origin', 'http://localhost:5173')
      .expect('X-Content-Type-Options', 'nosniff');
  });
  it('does not reflect an unapproved CORS origin', async () => {
    const response = await request(app.getHttpServer()).get('/health')
      .set('Origin', 'https://untrusted.example');
    expect(response.headers['access-control-allow-origin']).not.toBe('https://untrusted.example');
  });
  it('does not expose private storage as a static route', async () => {
    await request(app.getHttpServer()).get('/storage/private/probe').expect(404);
  });
});
