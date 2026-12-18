import { validateLocalEnvironment } from './local-environment';

const valid = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://ccdb_admin:example@localhost:5433/ccdb_dev?schema=public',
  FRONTEND_URL: 'http://localhost:5173',
};

describe('local environment guard', () => {
  it('accepts original local configuration', () => {
    const config = validateLocalEnvironment(valid);
    expect(config.port).toBe(3000);
    expect(config.postgresConnectionString).not.toContain('?');
    expect(config.databaseUrl).toContain('?schema=public');
  });

  it('accepts an explicit backend port with Next.js frontend', () => {
    expect(validateLocalEnvironment({
      ...valid, PORT: '4000', FRONTEND_URL: 'http://localhost:3000',
    }).port).toBe(4000);
  });

  it.each([
    ['NODE_ENV', 'production'],
    ['NODE_ENV', 'staging'],
    ['DATABASE_URL', 'postgresql://ccdb_admin:secret@remote.example:5433/ccdb_dev'],
    ['DATABASE_URL', 'postgresql://ccdb_admin:secret@localhost:54322/ccdb_dev'],
    ['DATABASE_URL', 'postgresql://ccdb_admin:secret@localhost:5433/ccdb_dev?host=remote.example'],
    ['DATABASE_URL', 'postgresql://ccdb_admin:secret@localhost:5433/other'],
    ['DATABASE_URL', 'postgresql://ccdb_admin:secret@localhost:5433/ccdb_dev?schema=other'],
    ['FRONTEND_URL', 'https://example.com'],
    ['PORT', 'invalid'],
    ['PORT', '0'],
    ['PORT', '5173'],
    ['PORT', '5433'],
    ['SMTP_HOST', 'smtp.example.com'],
    ['SMTP_PORT', '587'],
    ['SMTP_SECURE', 'true'],
    ['STORAGE_DRIVER', 'supabase'],
    ['STORAGE_PATH', '../public'],
  ])('rejects invalid %s', (key, value) => {
    expect(() => validateLocalEnvironment({ ...valid, [key]: value })).toThrow();
  });

  it('rejects missing database configuration', () => {
    expect(() => validateLocalEnvironment({ ...valid, DATABASE_URL: undefined })).toThrow();
  });
});
