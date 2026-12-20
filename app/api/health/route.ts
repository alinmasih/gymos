import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/**
 * GET /api/health — Lightweight production healthcheck verifying app and Supabase database connectivity.
 */
export async function GET() {
  const timestamp = new Date().toISOString();

  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from('gyms').select('id').limit(1);

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          service: 'gymos',
          database: 'unavailable',
          timestamp,
        },
        {
          status: 503,
          headers: { 'Cache-Control': 'no-store' },
        },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        service: 'gymos',
        database: 'connected',
        timestamp,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        service: 'gymos',
        database: 'unavailable',
        timestamp,
      },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }
}
