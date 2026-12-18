import { validateLocalEnvironment } from './local-environment';

const valid = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  SUPABASE_URL: 'http://127.0.0.1:54321',
  FRONTEND_URL: 'http://localhost:3000',
};

describe('local environment guard', () => {
  it('accepts the local stack and defaults to port 4000', () => {
    expect(validateLocalEnvironment(valid).port).toBe(4000);
  });

  it.each([
    ['NODE_ENV', 'production'],
    ['NODE_ENV', 'staging'],
    ['DATABASE_URL', 'postgresql://postgres:secret@db.example.com:54322/postgres'],
    ['DATABASE_URL', 'postgresql://postgres:secret@localhost:5433/postgres'],
    ['DATABASE_URL', 'postgresql://postgres:secret@localhost:54322/postgres?host=remote.example'],
    ['DATABASE_URL', 'postgresql://postgres:secret@localhost:54322/other'],
    ['SUPABASE_URL', 'https://example.supabase.co'],
    ['SUPABASE_URL', 'http://localhost:54321@remote.example:54321'],
    ['FRONTEND_URL', 'https://example.com'],
    ['PORT', 'invalid'],
    ['PORT', '0'],
  ])('rejects invalid %s', (key, value) => {
    expect(() => validateLocalEnvironment({ ...valid, [key]: value })).toThrow();
  });

  it('rejects missing database configuration', () => {
    expect(() => validateLocalEnvironment({ ...valid, DATABASE_URL: undefined })).toThrow();
  });
});
