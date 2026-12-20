import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import { MemberImportWizard } from '@/components/members/MemberImportWizard';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';

export const metadata = genPageMetadata({
  title: 'Import Members',
  description: 'Bulk import gym members from Excel or CSV files.',
});

export default async function MemberImportPage() {
  const tenantContext = await requireTenantContext({
    redirectPath: '/members/import',
  });

  const canCreate = hasPermission({
    role: tenantContext.activeGym.role,
    permission: 'members:create',
    customPermissions: tenantContext.activeGym.customPermissions,
  });

  if (!canCreate) {
    return (
      <WorkspaceShell
        tenantContext={tenantContext}
        activeRoute="members"
        pageTitle="Import Members"
      >
        <Alert variant="destructive">
          <AlertDescription>
            You do not have permission to import members in this gym workspace.
          </AlertDescription>
        </Alert>
      </WorkspaceShell>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: jobs } = await supabase
    .from('member_import_jobs')
    .select('*')
    .eq('gym_id', tenantContext.activeGym.id)
    .order('created_at', { ascending: false })
    .limit(25);

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="members"
      pageTitle="Import Members"
    >
      <MemberImportWizard initialJobs={jobs ?? []} />
    </WorkspaceShell>
  );
}
