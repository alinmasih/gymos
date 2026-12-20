import { NextResponse, type NextRequest } from 'next/server';

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
  backend: 'upstash' | 'memory';
};

type MemoryBucket = {
  count: number;
  resetAtMs: number;
};

const MAX_MEMORY_BUCKETS = 5000;
const memoryBuckets = new Map<string, MemoryBucket>();

function pruneExpiredBuckets({ nowMs }: { nowMs: number }): void {
  if (memoryBuckets.size < MAX_MEMORY_BUCKETS) {
    return;
  }

  for (const [bucketKey, bucket] of memoryBuckets.entries()) {
    if (bucket.resetAtMs <= nowMs) {
      memoryBuckets.delete(bucketKey);
    }
  }
}

function checkInMemoryRateLimit({
  key,
  limit,
  windowSeconds,
  nowMs,
}: {
  key: string;
  limit: number;
  windowSeconds: number;
  nowMs: number;
}): RateLimitResult {
  pruneExpiredBuckets({ nowMs });

  const windowMs = windowSeconds * 1000;
  const existing = memoryBuckets.get(key);

  if (!existing || existing.resetAtMs <= nowMs) {
    const resetAtMs = nowMs + windowMs;
    memoryBuckets.set(key, { count: 1, resetAtMs });
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      resetAtMs,
      retryAfterSeconds: windowSeconds,
      backend: 'memory',
    };
  }

  existing.count += 1;
  const allowed = existing.count <= limit;
  const remaining = Math.max(0, limit - existing.count);
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((existing.resetAtMs - nowMs) / 1000),
  );

  return {
    allowed,
    limit,
    remaining,
    resetAtMs: existing.resetAtMs,
    retryAfterSeconds,
    backend: 'memory',
  };
}

/**
 * Extracts a best-effort client IP address from forwarded request headers.
 */
export function getClientIp({ request }: { request: NextRequest | Request }): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const first = forwardedFor.split(',')[0]?.trim();
    if (first) {
      return first;
    }
  }

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }

  return 'unknown';
}

/**
 * Enforces a fixed-window rate limit backed by Upstash Redis REST when configured, with an in-memory fallback.
 */
export async function checkRateLimit({
  key,
  limit,
  windowSeconds,
  nowMs = Date.now(),
}: {
  key: string;
  limit: number;
  windowSeconds: number;
  nowMs?: number;
}): Promise<RateLimitResult> {
  if (typeof window !== 'undefined') {
    throw new Error('checkRateLimit can only run on the server.');
  }

  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (redisUrl && redisToken) {
    try {
      const namespacedKey = `gymos:rl:${key}`;
      const res = await fetch(`${redisUrl.replace(/\/$/, '')}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redisToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', namespacedKey],
          ['EXPIRE', namespacedKey, String(windowSeconds), 'NX'],
          ['TTL', namespacedKey],
        ]),
        cache: 'no-store',
      });

      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number }>;
        const count = Number(data[0]?.result ?? 1);
        const ttl = Number(data[2]?.result ?? windowSeconds);
        const effectiveTtl = ttl > 0 ? ttl : windowSeconds;
        const resetAtMs = nowMs + effectiveTtl * 1000;

        return {
          allowed: count <= limit,
          limit,
          remaining: Math.max(0, limit - count),
          resetAtMs,
          retryAfterSeconds: effectiveTtl,
          backend: 'upstash',
        };
      }
    } catch {
      // Fall back to in-memory limiter if Upstash REST is unreachable
    }
  }

  return checkInMemoryRateLimit({ key, limit, windowSeconds, nowMs });
}

/**
 * Builds a standardized 429 Too Many Requests response with rate-limit headers.
 */
export function rateLimitResponse({
  result,
  message = 'Too many requests. Please try again later.',
}: {
  result: RateLimitResult;
  message?: string;
}): NextResponse {
  return NextResponse.json(
    { error: message, retry_after_seconds: result.retryAfterSeconds },
    {
      status: 429,
      headers: {
        'Retry-After': String(result.retryAfterSeconds),
        'X-RateLimit-Limit': String(result.limit),
        'X-RateLimit-Remaining': String(result.remaining),
        'X-RateLimit-Reset': String(Math.floor(result.resetAtMs / 1000)),
      },
    },
  );
}

/**
 * Clears the in-memory rate-limit buckets (used by automated tests).
 */
export function clearInMemoryRateLimits(): void {
  memoryBuckets.clear();
}
