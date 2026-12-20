import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant } from '@/lib/api/tenant-api';
import { hasPermission } from '@/lib/auth/permissions';
import { loadGymAnalyticsSnapshot } from '@/lib/analytics/metrics';

/**
 * GET /api/reports — Returns member, revenue, membership, and trial analytics scoped to the active gym.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeApiTenant({ requiredPermission: 'members:view' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const dateFrom = request.nextUrl.searchParams.get('dateFrom') ?? undefined;
  const dateTo = request.nextUrl.searchParams.get('dateTo') ?? undefined;
  const supabase = await createSupabaseServerClient();

  const snapshot = await loadGymAnalyticsSnapshot({
    supabase,
    gymId: auth.context.activeGym.id,
    timezone: auth.context.activeGym.timezone,
    dateFrom,
    dateTo,
  });

  const canViewRevenue = hasPermission({
    role: auth.context.activeGym.role,
    permission: 'payments:view_reports',
    customPermissions: auth.context.activeGym.customPermissions,
  });

  return NextResponse.json({
    windows: snapshot.windows,
    memberMetrics: snapshot.memberMetrics,
    revenueMetrics: canViewRevenue ? snapshot.revenueMetrics : null,
    membershipMetrics: snapshot.membershipMetrics,
    trialMetrics: snapshot.trialMetrics,
  });
}
