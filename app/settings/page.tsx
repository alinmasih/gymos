import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import type { OperationalSettings } from '@/models/tenant';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import { GymSettingsForm } from '@/components/settings/GymSettingsForm';

export const metadata = genPageMetadata({
  title: 'Gym Settings',
  description: 'Configure your gym profile and workspace defaults.',
});

function parseOperationalSettings({
  raw,
}: {
  raw: unknown;
}): OperationalSettings {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const record = raw as Record<string, unknown>;
    return {
      trial_default_days:
        typeof record.trial_default_days === 'number'
          ? record.trial_default_days
          : 7,
      receipt_prefix:
        typeof record.receipt_prefix === 'string' &&
        record.receipt_prefix.trim()
          ? record.receipt_prefix
          : 'GYM',
      renewal_reminder_days:
        typeof record.renewal_reminder_days === 'number'
          ? record.renewal_reminder_days
          : 7,
    };
  }

  return {
    trial_default_days: 7,
    receipt_prefix: 'GYM',
    renewal_reminder_days: 7,
  };
}

export default async function SettingsPage() {
  const tenantContext = await requireTenantContext({
    redirectPath: '/settings',
  });
  const supabase = await createSupabaseServerClient();

  const { data: settingRow } = await supabase
    .from('gym_settings')
    .select('setting_value')
    .eq('gym_id', tenantContext.activeGym.id)
    .eq('setting_key', 'operations')
    .maybeSingle();

  const operations = parseOperationalSettings({
    raw: settingRow?.setting_value,
  });

  const canEdit = hasPermission({
    role: tenantContext.activeGym.role,
    permission: 'settings:manage',
    customPermissions: tenantContext.activeGym.customPermissions,
  });

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="settings"
      pageTitle="Settings"
    >
      <GymSettingsForm
        gym={tenantContext.activeGym}
        operations={operations}
        canEdit={canEdit}
      />
    </WorkspaceShell>
  );
}
