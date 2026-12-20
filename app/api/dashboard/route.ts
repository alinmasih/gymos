import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant } from '@/lib/api/tenant-api';
import { hasPermission } from '@/lib/auth/permissions';
import { loadGymAnalyticsSnapshot } from '@/lib/analytics/metrics';

/**
 * GET /api/dashboard — Returns gym-scoped dashboard metrics, renewals, and recent activity.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeApiTenant({ requiredPermission: 'members:view' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const dateFrom = request.nextUrl.searchParams.get('dateFrom') ?? undefined;
  const dateTo = request.nextUrl.searchParams.get('dateTo') ?? undefined;
  const supabase = await createSupabaseServerClient();

  const { data: settingsRow } = await supabase
    .from('gym_settings')
    .select('setting_value')
    .eq('gym_id', auth.context.activeGym.id)
    .eq('setting_key', 'operations')
    .maybeSingle();

  const rawSettings = settingsRow?.setting_value;
  const renewalReminderDays =
    rawSettings &&
    typeof rawSettings === 'object' &&
    !Array.isArray(rawSettings) &&
    typeof (rawSettings as Record<string, unknown>).renewal_reminder_days ===
      'number'
      ? ((rawSettings as Record<string, unknown>)
          .renewal_reminder_days as number)
      : 7;

  const snapshot = await loadGymAnalyticsSnapshot({
    supabase,
    gymId: auth.context.activeGym.id,
    timezone: auth.context.activeGym.timezone,
    renewalReminderDays,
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
    membershipMetrics: {
      ...snapshot.membershipMetrics,
      planPopularity: canViewRevenue
        ? snapshot.membershipMetrics.planPopularity
        : [],
    },
    trialMetrics: snapshot.trialMetrics,
    recentActivity: snapshot.recentActivity,
  });
}
