import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

/**
 * GET /search.json — Supplies an empty JSON index for the global KBar search provider.
 */
export async function GET() {
  return NextResponse.json([]);
}
