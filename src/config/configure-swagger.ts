import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function configureSwagger(app: INestApplication) {
  const swagger = new DocumentBuilder()
    .setTitle('CCDB API')
    .setDescription('Desarrollo local - M01 fase 1')
    .setVersion('0.1.0')
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, swagger));
}
