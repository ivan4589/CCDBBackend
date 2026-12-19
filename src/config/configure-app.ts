import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { browserSession } from '../auth/browser-session';

export function configureApp(app: INestApplication, frontendOrigin: string) {
  app.use(helmet({ contentSecurityPolicy: false }));
  app.enableCors({ origin: frontendOrigin, credentials: true });
  app.use(cookieParser());
  app.use(browserSession(frontendOrigin));
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));
}
