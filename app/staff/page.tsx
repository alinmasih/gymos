import { genPageMetadata } from '@/app/seo';
import { getPublicEnv } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import {
  StaffClient,
  type StaffMemberWithProfile,
} from '@/components/staff/StaffClient';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';

export const metadata = genPageMetadata({
  title: 'Staff Management',
  description: 'Invite staff, assign roles and permissions, and review audit logs.',
});

export default async function StaffPage() {
  const tenantContext = await requireTenantContext({ redirectPath: '/staff' });

  const canManageStaff = hasPermission({
    role: tenantContext.activeGym.role,
    permission: 'staff:manage',
    customPermissions: tenantContext.activeGym.customPermissions,
  });

  if (!canManageStaff) {
    return (
      <WorkspaceShell
        tenantContext={tenantContext}
        activeRoute="staff"
        pageTitle="Staff"
      >
        <Alert variant="destructive">
          <AlertDescription>
            You do not have permission to manage staff in this workspace.
          </AlertDescription>
        </Alert>
      </WorkspaceShell>
    );
  }

  const supabase = await createSupabaseServerClient();
  const gymId = tenantContext.activeGym.id;
  const [{ data: staff }, { data: invitations }, { data: auditLogs }] =
    await Promise.all([
      supabase
        .from('gym_members')
        .select('*, profiles (id, full_name, email, phone)')
        .eq('gym_id', gymId)
        .order('created_at', { ascending: true }),
      supabase
        .from('staff_invitations')
        .select('*')
        .eq('gym_id', gymId)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('audit_logs')
        .select('*')
        .eq('gym_id', gymId)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

  const enrichedStaff: StaffMemberWithProfile[] = (staff ?? []).map((gm) => ({
    ...gm,
    profiles: Array.isArray(gm.profiles)
      ? (gm.profiles[0] ?? null)
      : gm.profiles,
  }));

  const publicEnv = getPublicEnv();

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="staff"
      pageTitle="Staff"
    >
      <StaffClient
        staff={enrichedStaff}
        invitations={invitations ?? []}
        auditLogs={auditLogs ?? []}
        currentUserId={tenantContext.user.id}
        appUrl={publicEnv.NEXT_PUBLIC_APP_URL}
      />
    </WorkspaceShell>
  );
}
