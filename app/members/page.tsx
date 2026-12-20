import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import { MembersDirectoryClient } from '@/components/members/MembersDirectoryClient';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';

export const metadata = genPageMetadata({
  title: 'Members',
  description: 'Manage gym members, statuses, and bulk imports.',
});

export default async function MembersPage() {
  const tenantContext = await requireTenantContext({
    redirectPath: '/members',
  });

  const canView = hasPermission({
    role: tenantContext.activeGym.role,
    permission: 'members:view',
    customPermissions: tenantContext.activeGym.customPermissions,
  });

  const canCreate = hasPermission({
    role: tenantContext.activeGym.role,
    permission: 'members:create',
    customPermissions: tenantContext.activeGym.customPermissions,
  });

  if (!canView) {
    return (
      <WorkspaceShell
        tenantContext={tenantContext}
        activeRoute="members"
        pageTitle="Members"
      >
        <Alert variant="destructive">
          <AlertDescription>
            You do not have permission to view members in this gym workspace.
          </AlertDescription>
        </Alert>
      </WorkspaceShell>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: members, count } = await supabase
    .from('members')
    .select('*', { count: 'exact' })
    .eq('gym_id', tenantContext.activeGym.id)
    .order('created_at', { ascending: false })
    .range(0, 19);

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="members"
      pageTitle="Members"
    >
      <MembersDirectoryClient
        initialMembers={members ?? []}
        initialTotal={count ?? 0}
        canCreate={canCreate}
      />
    </WorkspaceShell>
  );
}
