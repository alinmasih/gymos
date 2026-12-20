import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPublicEnv, getServerEnv } from '@/lib/env';

describe('environment validation', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_APP_URL: 'http://localhost:6006',
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
      SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_service_role_key',
    };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.unstubAllGlobals();
  });

  it('returns validated public env variables', () => {
    const env = getPublicEnv();
    expect(env.NEXT_PUBLIC_APP_URL).toBe('http://localhost:6006');
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe('https://example.supabase.co');
    expect(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).toBe(
      'sb_publishable_test_key',
    );
  });

  it('throws when a public env variable is invalid or missing', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'not-a-url';
    expect(() => getPublicEnv()).toThrow(/Invalid public environment variables/);
  });

  it('returns validated server env variables in Node', () => {
    const env = getServerEnv();
    expect(env.SUPABASE_SERVICE_ROLE_KEY).toBe('sb_secret_service_role_key');
  });

  it('throws when SUPABASE_SERVICE_ROLE_KEY is missing', () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(() => getServerEnv()).toThrow(/Invalid server environment variables/);
  });

  it('throws if getServerEnv is called in a browser environment', () => {
    vi.stubGlobal('window', {});
    expect(() => getServerEnv()).toThrow(/browser environment/);
  });
});
