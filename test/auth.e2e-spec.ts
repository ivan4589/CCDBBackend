import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/config/configure-app';
import { AuthService } from '../src/auth/auth.service';

describe('Auth HTTP validation (mocked service)',()=>{
  let app:INestApplication<App>;
  const register=jest.fn().mockResolvedValue({mensaje:'ok'});
  beforeAll(async()=>{
    const m=await Test.createTestingModule({imports:[AppModule]}).overrideProvider(AuthService).useValue({register}).compile();
    app=m.createNestApplication();configureApp(app,'http://localhost:5173');await app.init();
  });
  afterAll(async()=>{await app.close();});
  it('rejects invalid registration',async()=>{await request(app.getHttpServer()).post('/auth/register').send({correo:'bad'}).expect(400);expect(register).not.toHaveBeenCalled();});
  it('rejects public role injection',async()=>{await request(app.getHttpServer()).post('/auth/register').send({correo:'test@example.invalid',nombres:'Test',apellidos:'User',fechaNacimiento:'2000-01-01',celular:'12345678',contrasena:'long-password-123',aceptaPrivacidad:true,rol:'SUPER_ADMIN'}).expect(400);expect(register).not.toHaveBeenCalled();});
  it('requires bearer for me',async()=>{await request(app.getHttpServer()).get('/auth/me').expect(401);});
  it('accepts valid DTO',async()=>{await request(app.getHttpServer()).post('/auth/register').send({correo:'test@example.invalid',nombres:'Test',apellidos:'User',fechaNacimiento:'2000-01-01',celular:'12345678',contrasena:'long-password-123',aceptaPrivacidad:true}).expect(200).expect('Cache-Control','no-store');expect(register).toHaveBeenCalledTimes(1);});
});
