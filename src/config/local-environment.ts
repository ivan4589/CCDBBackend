type Environment = Record<string, string | undefined>;

function parseUrl(value: string | undefined, name: string): URL {
  if (!value) throw new Error(name + ' es obligatoria');
  try {
    return new URL(value);
  } catch {
    throw new Error(name + ' no es una URL válida');
  }
}

const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);

export function validateLocalEnvironment(env: Environment) {
  if (env.NODE_ENV !== 'development' && env.NODE_ENV !== 'test') {
    throw new Error('M01 fase 1: únicamente development o test');
  }
  const databaseUrl = parseUrl(env.DATABASE_URL, 'DATABASE_URL');
  if (
    !['postgresql:', 'postgres:'].includes(databaseUrl.protocol) ||
    !loopback.has(databaseUrl.hostname) ||
    databaseUrl.port !== '5433' ||
    databaseUrl.pathname !== '/ccdb_dev' ||
    databaseUrl.username !== 'ccdb_admin' ||
    !databaseUrl.password ||
    !['', '?schema=public'].includes(databaseUrl.search) ||
    databaseUrl.hash
  ) {
    throw new Error('DATABASE_URL debe apuntar a ccdb_dev local (5433)');
  }
  const frontendUrl = parseUrl(env.FRONTEND_URL, 'FRONTEND_URL');
  if (
    frontendUrl.protocol !== 'http:' ||
    !loopback.has(frontendUrl.hostname) ||
    !['3000', '5173'].includes(frontendUrl.port) ||
    frontendUrl.pathname !== '/' ||
    frontendUrl.username || frontendUrl.password ||
    frontendUrl.search || frontendUrl.hash
  ) {
    throw new Error('FRONTEND_URL debe ser un origen local (3000 o 5173)');
  }
  const port = Number(env.PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1024 || port > 65535 ||
      port === Number(frontendUrl.port) || [5433, 1025, 8025].includes(port)) {
    throw new Error('PORT inválido o reservado por otro servicio local');
  }
  const smtpHost = env.SMTP_HOST ?? '127.0.0.1';
  if (!loopback.has(smtpHost) ||
      (env.SMTP_PORT ?? '1025') !== '1025' ||
      (env.SMTP_SECURE ?? 'false') !== 'false') {
    throw new Error('SMTP debe apuntar a Mailpit local sin TLS');
  }
  if ((env.STORAGE_DRIVER ?? 'local') !== 'local' ||
      (env.STORAGE_PATH ?? './storage/private') !== './storage/private') {
    throw new Error('El almacenamiento debe ser local y privado');
  }
  const pgUrl = new URL(databaseUrl.href);
  pgUrl.search = '';
  return {
    databaseUrl: databaseUrl.href,
    postgresConnectionString: pgUrl.href,
    frontendOrigin: frontendUrl.origin,
    port,
  };
}
