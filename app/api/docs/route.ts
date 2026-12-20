import { NextResponse } from 'next/server';
import { getPublicEnv } from '@/lib/env';
import { buildOpenApiSpec } from '@/lib/api/openapi';

/**
 * GET /api/docs — Returns the GymOS OpenAPI 3.1 JSON specification.
 */
export async function GET() {
  const env = getPublicEnv();
  const spec = buildOpenApiSpec({ baseUrl: env.NEXT_PUBLIC_APP_URL });
  return NextResponse.json(spec);
}
