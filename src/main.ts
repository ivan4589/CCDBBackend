import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { validateLocalEnvironment } from './config/local-environment';

async function bootstrap() {
  const config = validateLocalEnvironment(process.env);
  const app = await NestFactory.create(AppModule);
  app.use(helmet({ contentSecurityPolicy: false }));
  app.enableCors({
    origin: config.frontendOrigin,
    credentials: true,
  });
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));
  const swagger = new DocumentBuilder()
    .setTitle('CCDB API')
    .setDescription('Desarrollo local - M01 fase 1')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, swagger));
  app.enableShutdownHooks();
  await app.listen(config.port, '127.0.0.1');
}
bootstrap().catch((error: unknown) => {
  // Los errores de configuración no contienen valores de credenciales.
  console.error(error instanceof Error ? error.message : 'Error de arranque');
  process.exitCode = 1;
});
