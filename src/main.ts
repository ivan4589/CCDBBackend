import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { validateLocalEnvironment } from './config/local-environment';
import { configureApp } from './config/configure-app';
import { configureSwagger } from './config/configure-swagger';

async function bootstrap() {
  const config = validateLocalEnvironment(process.env);
  const app = await NestFactory.create(AppModule);
  configureApp(app, config.frontendOrigin);
  configureSwagger(app);
  app.enableShutdownHooks();
  await app.listen(config.port, '127.0.0.1');
}
bootstrap().catch(() => {
  console.error('No se pudo iniciar CCDB. Compruebe la configuración local y los puertos.');
  process.exitCode = 1;
});
