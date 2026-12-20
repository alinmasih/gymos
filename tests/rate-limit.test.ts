import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  checkRateLimit,
  clearInMemoryRateLimits,
  getClientIp,
  rateLimitResponse,
} from '@/lib/security/rate-limit';

describe('rate limiting', () => {
  beforeEach(() => {
    clearInMemoryRateLimits();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearInMemoryRateLimits();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  it('allows requests up to the configured limit and blocks overflow', async () => {
    const nowMs = 1_700_000_000_000;

    const r1 = await checkRateLimit({
      key: 'test:gym:1',
      limit: 2,
      windowSeconds: 60,
      nowMs,
    });
    const r2 = await checkRateLimit({
      key: 'test:gym:1',
      limit: 2,
      windowSeconds: 60,
      nowMs: nowMs + 1000,
    });
    const r3 = await checkRateLimit({
      key: 'test:gym:1',
      limit: 2,
      windowSeconds: 60,
      nowMs: nowMs + 2000,
    });

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
    expect(r3.backend).toBe('memory');
  });

  it('resets the window after expiry and isolates separate keys', async () => {
    const nowMs = 1_700_000_000_000;

    await checkRateLimit({
      key: 'key-a',
      limit: 1,
      windowSeconds: 30,
      nowMs,
    });
    const blockedA = await checkRateLimit({
      key: 'key-a',
      limit: 1,
      windowSeconds: 30,
      nowMs: nowMs + 5000,
    });
    const allowedB = await checkRateLimit({
      key: 'key-b',
      limit: 1,
      windowSeconds: 30,
      nowMs: nowMs + 5000,
    });
    const resetA = await checkRateLimit({
      key: 'key-a',
      limit: 1,
      windowSeconds: 30,
      nowMs: nowMs + 31_000,
    });

    expect(blockedA.allowed).toBe(false);
    expect(allowedB.allowed).toBe(true);
    expect(resetA.allowed).toBe(true);
  });

  it('uses Upstash Redis REST pipeline when configured', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'secret-token';

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ result: 3 }, { result: 1 }, { result: 42 }],
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await checkRateLimit({
      key: 'payments:gym-1',
      limit: 2,
      windowSeconds: 60,
      nowMs: 1_700_000_000_000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.backend).toBe('upstash');
    expect(res.allowed).toBe(false);
    expect(res.retryAfterSeconds).toBe(42);
  });

  it('builds a 429 response with standard Retry-After and rate-limit headers', async () => {
    const res = rateLimitResponse({
      result: {
        allowed: false,
        limit: 15,
        remaining: 0,
        resetAtMs: 1_700_000_060_000,
        retryAfterSeconds: 45,
        backend: 'memory',
      },
    });

    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('45');
    expect(res.headers.get('X-RateLimit-Limit')).toBe('15');
    expect(res.headers.get('X-RateLimit-Remaining')).toBe('0');

    const json = (await res.json()) as { error: string };
    expect(json.error).toContain('Too many requests');
  });

  it('extracts client IP safely from proxy headers', () => {
    const req = new NextRequest('http://localhost/api/webhooks/razorpay', {
      headers: {
        'x-forwarded-for': '203.0.113.10, 10.0.0.1',
      },
    });
    expect(getClientIp({ request: req })).toBe('203.0.113.10');
  });
});
