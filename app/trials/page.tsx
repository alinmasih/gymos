import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import {
  deriveTrialStatus,
  getTodayInTimezone,
} from '@/lib/memberships/lifecycle';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import { TrialsClient, type EnrichedTrial } from '@/components/trials/TrialsClient';

export const metadata = genPageMetadata({
  title: 'Trials',
  description: 'Manage free gym trials and convert them to memberships.',
});

export default async function TrialsPage() {
  const tenantContext = await requireTenantContext({ redirectPath: '/trials' });
  const supabase = await createSupabaseServerClient();
  const gymId = tenantContext.activeGym.id;

  const [{ data: trials }, { data: members }, { data: activePlans }, { data: settingsRow }] =
    await Promise.all([
      supabase
        .from('trials')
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
      supabase
        .from('gym_settings')
        .select('setting_value')
        .eq('gym_id', gymId)
        .eq('setting_key', 'operations')
        .maybeSingle(),
    ]);

  const today = getTodayInTimezone({
    timezone: tenantContext.activeGym.timezone,
  });

  const enrichedTrials: EnrichedTrial[] = (trials ?? []).map((tr) => {
    const joinedMember = Array.isArray(tr.members)
      ? (tr.members[0] ?? null)
      : tr.members;

    return {
      ...tr,
      members: joinedMember,
      effective_status: deriveTrialStatus({
        storedStatus: tr.status,
        startDate: tr.start_date,
        endDate: tr.end_date,
        today,
      }),
    };
  });

  const rawSettings = settingsRow?.setting_value;
  const defaultTrialDays =
    rawSettings &&
    typeof rawSettings === 'object' &&
    !Array.isArray(rawSettings) &&
    typeof (rawSettings as Record<string, unknown>).trial_default_days === 'number'
      ? ((rawSettings as Record<string, unknown>).trial_default_days as number)
      : 7;

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="trials"
      pageTitle="Trials"
    >
      <TrialsClient
        trials={enrichedTrials}
        members={members ?? []}
        activePlans={activePlans ?? []}
        defaultTrialDays={defaultTrialDays}
        today={today}
        canManageTrials={hasPermission({
          role: tenantContext.activeGym.role,
          permission: 'trials:manage',
          customPermissions: tenantContext.activeGym.customPermissions,
        })}
        canCreateMemberships={hasPermission({
          role: tenantContext.activeGym.role,
          permission: 'memberships:create',
          customPermissions: tenantContext.activeGym.customPermissions,
        })}
      />
    </WorkspaceShell>
  );
}
