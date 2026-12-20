import { genPageMetadata } from '@/app/seo';
import { getPublicEnv } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import { maskWebhookSecret } from '@/lib/integrations/n8n';
import type { PublicWebhookSummary } from '@/models/integration';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import { IntegrationsClient } from '@/components/integrations/IntegrationsClient';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';

export const metadata = genPageMetadata({
  title: 'Integrations',
  description: 'Configure n8n automation webhooks and inspect OpenAPI docs.',
});

export default async function IntegrationsPage() {
  const tenantContext = await requireTenantContext({
    redirectPath: '/integrations',
  });

  const canManage = hasPermission({
    role: tenantContext.activeGym.role,
    permission: 'integrations:manage',
    customPermissions: tenantContext.activeGym.customPermissions,
  });

  if (!canManage) {
    return (
      <WorkspaceShell
        tenantContext={tenantContext}
        activeRoute="integrations"
        pageTitle="Integrations"
      >
        <Alert variant="destructive">
          <AlertDescription>
            You do not have permission to manage n8n integrations in this
            workspace.
          </AlertDescription>
        </Alert>
      </WorkspaceShell>
    );
  }

  const supabase = await createSupabaseServerClient();
  const gymId = tenantContext.activeGym.id;
  const [{ data: webhooks }, { data: deliveries }] = await Promise.all([
    supabase
      .from('automation_webhooks')
      .select('*')
      .eq('gym_id', gymId)
      .order('created_at', { ascending: false }),
    supabase
      .from('automation_webhook_deliveries')
      .select('*')
      .eq('gym_id', gymId)
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  const safeWebhooks: PublicWebhookSummary[] = (webhooks ?? []).map((wh) => ({
    id: wh.id,
    gym_id: wh.gym_id,
    name: wh.name,
    endpoint_url: wh.endpoint_url,
    secret_preview: maskWebhookSecret({ secret: wh.secret }),
    subscribed_events: wh.subscribed_events,
    is_active: wh.is_active,
    created_at: wh.created_at,
    updated_at: wh.updated_at,
  }));

  const publicEnv = getPublicEnv();

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="integrations"
      pageTitle="Integrations"
    >
      <IntegrationsClient
        webhooks={safeWebhooks}
        deliveries={deliveries ?? []}
        appUrl={publicEnv.NEXT_PUBLIC_APP_URL}
      />
    </WorkspaceShell>
  );
}
