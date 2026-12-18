import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { validateLocalEnvironment } from './src/config/local-environment';

const config = validateLocalEnvironment(process.env);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: config.databaseUrl,
  },
});
