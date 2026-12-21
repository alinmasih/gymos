import crypto from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { getServerEnv } from '@/lib/env';

/**
 * Verifies the Bearer N8N_API_SECRET header for machine-to-machine n8n endpoints.
 */
export function authorizeN8nRequest(
  request: NextRequest,
): NextResponse | null {
  const env = getServerEnv();
  const configuredSecret = env.N8N_API_SECRET;

  if (!configuredSecret) {
    return NextResponse.json(
      { error: 'N8N_API_SECRET is not configured on the server.' },
      { status: 500 },
    );
  }

  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return NextResponse.json(
      { error: 'Missing Bearer authorization header.' },
      { status: 401 },
    );
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const expectedBuf = Buffer.from(configuredSecret, 'utf8');
  const actualBuf = Buffer.from(token, 'utf8');

  if (
    expectedBuf.length !== actualBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return NextResponse.json(
      { error: 'Invalid n8n API secret.' },
      { status: 401 },
    );
  }

  return null;
}
