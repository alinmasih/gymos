import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import { loadGymAnalyticsSnapshot } from '@/lib/analytics/metrics';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import { ReportsClient } from '@/components/reports/ReportsClient';

export const metadata = genPageMetadata({
  title: 'Reports',
  description: 'GymOS member, revenue, membership, and trial analytics.',
});

export default async function ReportsPage() {
  const tenantContext = await requireTenantContext({
    redirectPath: '/reports',
  });
  const supabase = await createSupabaseServerClient();

  const snapshot = await loadGymAnalyticsSnapshot({
    supabase,
    gymId: tenantContext.activeGym.id,
    timezone: tenantContext.activeGym.timezone,
  });

  const canViewRevenue = hasPermission({
    role: tenantContext.activeGym.role,
    permission: 'payments:view_reports',
    customPermissions: tenantContext.activeGym.customPermissions,
  });

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="reports"
      pageTitle="Reports"
    >
      <ReportsClient
        initialData={{
          windows: snapshot.windows,
          memberMetrics: snapshot.memberMetrics,
          revenueMetrics: canViewRevenue ? snapshot.revenueMetrics : null,
          membershipMetrics: snapshot.membershipMetrics,
          trialMetrics: snapshot.trialMetrics,
        }}
        currency={tenantContext.activeGym.currency}
        canViewRevenue={canViewRevenue}
      />
    </WorkspaceShell>
  );
}
