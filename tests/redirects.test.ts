import { describe, expect, it } from 'vitest';
import { sanitizeRedirectPath } from '@/lib/auth/redirects';

describe('sanitizeRedirectPath', () => {
  it('allows safe internal paths', () => {
    expect(
      sanitizeRedirectPath({ nextPath: '/dashboard', fallback: '/dashboard' }),
    ).toBe('/dashboard');
    expect(
      sanitizeRedirectPath({
        nextPath: '/members?status=active',
        fallback: '/dashboard',
      }),
    ).toBe('/members?status=active');
  });

  it('rejects external URLs, protocol-relative paths, and backslashes', () => {
    expect(
      sanitizeRedirectPath({
        nextPath: 'https://evil.example/phish',
        fallback: '/dashboard',
      }),
    ).toBe('/dashboard');
    expect(
      sanitizeRedirectPath({
        nextPath: '//evil.example/phish',
        fallback: '/dashboard',
      }),
    ).toBe('/dashboard');
    expect(
      sanitizeRedirectPath({
        nextPath: '/\\evil.example',
        fallback: '/dashboard',
      }),
    ).toBe('/dashboard');
    expect(
      sanitizeRedirectPath({ nextPath: undefined, fallback: '/dashboard' }),
    ).toBe('/dashboard');
  });
});
