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
    databaseUrl.port !== '54322' ||
    databaseUrl.pathname !== '/postgres' ||
    !databaseUrl.username ||
    !databaseUrl.password ||
    databaseUrl.search ||
    databaseUrl.hash
  ) {
    throw new Error('DATABASE_URL debe apuntar al PostgreSQL local de CCDB (54322)');
  }
  const supabaseUrl = parseUrl(env.SUPABASE_URL, 'SUPABASE_URL');
  if (
    supabaseUrl.protocol !== 'http:' ||
    !loopback.has(supabaseUrl.hostname) ||
    supabaseUrl.port !== '54321' ||
    supabaseUrl.pathname !== '/' ||
    supabaseUrl.username || supabaseUrl.password ||
    supabaseUrl.search || supabaseUrl.hash
  ) {
    throw new Error('SUPABASE_URL debe apuntar a la API local (54321)');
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
  const port = Number(env.PORT ?? '4000');
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('PORT inválido');
  }
  return {
    databaseUrl: databaseUrl.href,
    supabaseUrl: supabaseUrl.origin,
    frontendOrigin: frontendUrl.origin,
    port,
  };
}
