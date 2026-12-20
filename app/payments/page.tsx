import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import {
  PaymentsClient,
  type EnrichedPayment,
} from '@/components/payments/PaymentsClient';

export const metadata = genPageMetadata({
  title: 'Payments',
  description: 'Manage Razorpay payment links, desk payments, and refunds.',
});

export default async function PaymentsPage() {
  const tenantContext = await requireTenantContext({
    redirectPath: '/payments',
  });
  const supabase = await createSupabaseServerClient();
  const gymId = tenantContext.activeGym.id;

  const [{ data: payments }, { data: members }, { data: pendingMemberships }] =
    await Promise.all([
      supabase
        .from('payments')
        .select(
          '*, members (id, full_name, member_code, phone), memberships (id, plan_name_snapshot), receipts (id, receipt_number)',
        )
        .eq('gym_id', gymId)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('members')
        .select('id, full_name, member_code, phone')
        .eq('gym_id', gymId)
        .order('full_name', { ascending: true }),
      supabase
        .from('memberships')
        .select('id, member_id, plan_name_snapshot, price_snapshot')
        .eq('gym_id', gymId)
        .eq('status', 'pending_payment')
        .order('created_at', { ascending: false }),
    ]);

  const enrichedPayments: EnrichedPayment[] = (payments ?? []).map((p) => ({
    ...p,
    members: Array.isArray(p.members) ? (p.members[0] ?? null) : p.members,
    memberships: Array.isArray(p.memberships)
      ? (p.memberships[0] ?? null)
      : p.memberships,
    receipts: p.receipts,
  }));

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="payments"
      pageTitle="Payments"
    >
      <PaymentsClient
        initialPayments={enrichedPayments}
        members={members ?? []}
        pendingMemberships={pendingMemberships ?? []}
        currency={tenantContext.activeGym.currency}
        canInitiate={hasPermission({
          role: tenantContext.activeGym.role,
          permission: 'payments:initiate',
          customPermissions: tenantContext.activeGym.customPermissions,
        })}
        canRefund={hasPermission({
          role: tenantContext.activeGym.role,
          permission: 'payments:view_reports',
          customPermissions: tenantContext.activeGym.customPermissions,
        })}
      />
    </WorkspaceShell>
  );
}
