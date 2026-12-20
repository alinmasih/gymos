import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import { loadGymAnalyticsSnapshot } from '@/lib/analytics/metrics';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import { DashboardClient } from '@/components/dashboard/DashboardClient';

export const metadata = genPageMetadata({
  title: 'Dashboard',
  description: 'GymOS multi-tenant operational dashboard.',
});

export default async function DashboardPage() {
  const tenantContext = await requireTenantContext({
    redirectPath: '/dashboard',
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
      activeRoute="dashboard"
      pageTitle="Dashboard"
    >
      <DashboardClient
        initialData={{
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
        }}
        currency={tenantContext.activeGym.currency}
        timezone={tenantContext.activeGym.timezone}
      />
    </WorkspaceShell>
  );
}
