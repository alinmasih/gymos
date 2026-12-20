import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import {
  buildReportCsv,
  type ReportExportType,
} from '@/lib/analytics/csv-export';
import { loadGymAnalyticsSnapshot } from '@/lib/analytics/metrics';

const ALLOWED_TYPES: readonly ReportExportType[] = [
  'members',
  'revenue',
  'memberships',
  'trials',
];

/**
 * GET /api/reports/export?type=members|revenue|memberships|trials — Exports gym-scoped report CSV.
 */
export async function GET(request: NextRequest) {
  const rawType = request.nextUrl.searchParams.get('type') ?? 'members';

  if (!ALLOWED_TYPES.includes(rawType as ReportExportType)) {
    return jsonError({ message: 'Invalid report type.', status: 400 });
  }

  const reportType = rawType as ReportExportType;
  const auth = await authorizeApiTenant({
    requiredPermission:
      reportType === 'revenue' ? 'payments:view_reports' : 'members:view',
  });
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

  const csv = buildReportCsv({
    type: reportType,
    snapshot,
    timezone: auth.context.activeGym.timezone,
  });

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="gymos-${reportType}-report.csv"`,
    },
  });
}
