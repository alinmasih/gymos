import { notFound } from 'next/navigation';
import { z } from 'zod';
import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import {
  deriveMembershipStatus,
  deriveTrialStatus,
  getTodayInTimezone,
} from '@/lib/memberships/lifecycle';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import { MemberProfileClient } from '@/components/members/MemberProfileClient';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';

export const metadata = genPageMetadata({
  title: 'Member Profile',
  description: 'View and manage gym member details.',
});

const uuidSchema = z.string().uuid();

export default async function MemberProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const tenantContext = await requireTenantContext({
    redirectPath: '/members',
  });

  const canView = hasPermission({
    role: tenantContext.activeGym.role,
    permission: 'members:view',
    customPermissions: tenantContext.activeGym.customPermissions,
  });

  if (!canView) {
    return (
      <WorkspaceShell
        tenantContext={tenantContext}
        activeRoute="members"
        pageTitle="Member Profile"
      >
        <Alert variant="destructive">
          <AlertDescription>
            You do not have permission to view member profiles.
          </AlertDescription>
        </Alert>
      </WorkspaceShell>
    );
  }

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  const gymId = tenantContext.activeGym.id;
  const [{ data: member }, { data: activity }, { data: memberships }, { data: trials }, { data: payments }] =
    await Promise.all([
      supabase
        .from('members')
        .select('*')
        .eq('id', id)
        .eq('gym_id', gymId)
        .maybeSingle(),
      supabase
        .from('audit_logs')
        .select('*')
        .eq('gym_id', gymId)
        .eq('entity_type', 'member')
        .eq('entity_id', id)
        .order('created_at', { ascending: false })
        .limit(25),
      supabase
        .from('memberships')
        .select('*')
        .eq('gym_id', gymId)
        .eq('member_id', id)
        .order('created_at', { ascending: false }),
      supabase
        .from('trials')
        .select('*')
        .eq('gym_id', gymId)
        .eq('member_id', id)
        .order('created_at', { ascending: false }),
      supabase
        .from('payments')
        .select('*, receipts (id, receipt_number)')
        .eq('gym_id', gymId)
        .eq('member_id', id)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

  if (!member) {
    notFound();
  }

  const today = getTodayInTimezone({
    timezone: tenantContext.activeGym.timezone,
  });

  const enrichedMemberships = (memberships ?? []).map((ms) => ({
    ...ms,
    effective_status: deriveMembershipStatus({
      storedStatus: ms.status,
      endDate: ms.end_date,
      today,
    }),
  }));

  const enrichedTrials = (trials ?? []).map((tr) => ({
    ...tr,
    effective_status: deriveTrialStatus({
      storedStatus: tr.status,
      startDate: tr.start_date,
      endDate: tr.end_date,
      today,
    }),
  }));

  const canEdit = hasPermission({
    role: tenantContext.activeGym.role,
    permission: 'members:edit',
    customPermissions: tenantContext.activeGym.customPermissions,
  });

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="members"
      pageTitle={member.full_name}
    >
      <MemberProfileClient
        member={member}
        activity={activity ?? []}
        memberships={enrichedMemberships}
        trials={enrichedTrials}
        payments={payments ?? []}
        canEdit={canEdit}
      />
    </WorkspaceShell>
  );
}
