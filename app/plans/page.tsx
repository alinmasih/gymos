import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import { PlansClient } from '@/components/plans/PlansClient';

export const metadata = genPageMetadata({
  title: 'Membership Plans',
  description: 'Configure gym membership plans and pricing.',
});

export default async function PlansPage() {
  const tenantContext = await requireTenantContext({ redirectPath: '/plans' });
  const supabase = await createSupabaseServerClient();

  const { data: plans } = await supabase
    .from('membership_plans')
    .select('*')
    .eq('gym_id', tenantContext.activeGym.id)
    .order('created_at', { ascending: false });

  const canManage = hasPermission({
    role: tenantContext.activeGym.role,
    permission: 'plans:manage',
    customPermissions: tenantContext.activeGym.customPermissions,
  });

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="plans"
      pageTitle="Membership Plans"
    >
      <PlansClient
        plans={plans ?? []}
        defaultCurrency={tenantContext.activeGym.currency}
        canManage={canManage}
      />
    </WorkspaceShell>
  );
}
