import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import {
  deriveMembershipStatus,
  getTodayInTimezone,
} from '@/lib/memberships/lifecycle';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import {
  MembershipsClient,
  type EnrichedMembership,
} from '@/components/memberships/MembershipsClient';

export const metadata = genPageMetadata({
  title: 'Memberships',
  description: 'Assign, renew, and track gym memberships.',
});

export default async function MembershipsPage() {
  const tenantContext = await requireTenantContext({
    redirectPath: '/memberships',
  });
  const supabase = await createSupabaseServerClient();
  const gymId = tenantContext.activeGym.id;

  const [{ data: memberships }, { data: members }, { data: activePlans }] =
    await Promise.all([
      supabase
        .from('memberships')
        .select('*, members (id, full_name, member_code, phone)')
        .eq('gym_id', gymId)
        .order('created_at', { ascending: false }),
      supabase
        .from('members')
        .select('id, full_name, member_code')
        .eq('gym_id', gymId)
        .order('full_name', { ascending: true }),
      supabase
        .from('membership_plans')
        .select('*')
        .eq('gym_id', gymId)
        .eq('status', 'active')
        .order('price', { ascending: true }),
    ]);

  const today = getTodayInTimezone({
    timezone: tenantContext.activeGym.timezone,
  });

  const enriched: EnrichedMembership[] = (memberships ?? []).map((ms) => {
    const joinedMember = Array.isArray(ms.members)
      ? (ms.members[0] ?? null)
      : ms.members;

    return {
      ...ms,
      members: joinedMember,
      effective_status: deriveMembershipStatus({
        storedStatus: ms.status,
        endDate: ms.end_date,
        today,
      }),
    };
  });

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="memberships"
      pageTitle="Memberships"
    >
      <MembershipsClient
        memberships={enriched}
        members={members ?? []}
        activePlans={activePlans ?? []}
        today={today}
        currency={tenantContext.activeGym.currency}
        canManage={hasPermission({
          role: tenantContext.activeGym.role,
          permission: 'memberships:create',
          customPermissions: tenantContext.activeGym.customPermissions,
        })}
      />
    </WorkspaceShell>
  );
}
