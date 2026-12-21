import { notFound } from 'next/navigation';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { verifyEnrollmentToken } from '@/lib/integrations/enrollment-token';
import { EnrollClient } from '@/components/enroll/EnrollClient';

export const dynamic = 'force-dynamic';

export default async function PublicEnrollPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  const { token } = await params;
  const { paid } = await searchParams;
  const payload = verifyEnrollmentToken({ token });

  if (!payload) {
    notFound();
  }

  const admin = createSupabaseAdminClient();

  const [{ data: gym }, { data: member }, { data: plans }] = await Promise.all([
    admin
      .from('gyms')
      .select('id, name, currency, phone, city')
      .eq('id', payload.gymId)
      .maybeSingle(),
    admin
      .from('members')
      .select('id, full_name, phone')
      .eq('id', payload.memberId)
      .eq('gym_id', payload.gymId)
      .maybeSingle(),
    admin
      .from('membership_plans')
      .select('id, name, description, duration, duration_unit, price, currency, features')
      .eq('gym_id', payload.gymId)
      .eq('status', 'active')
      .order('price', { ascending: true }),
  ]);

  if (!gym || !member) {
    notFound();
  }

  let alreadyConverted = false;
  let defaultPlanId = plans?.[0]?.id ?? '';
  let contextLabel = 'Complete Your Gym Membership';

  if (payload.type === 'trial_enroll') {
    const { data: trial } = await admin
      .from('trials')
      .select('id, status, end_date')
      .eq('id', payload.trialId)
      .eq('gym_id', payload.gymId)
      .maybeSingle();

    if (!trial) {
      notFound();
    }
    alreadyConverted = trial.status === 'converted';
    contextLabel = 'Convert Your Trial to a Full Membership';
  } else {
    const { data: ms } = await admin
      .from('memberships')
      .select('id, plan_id, plan_name_snapshot, end_date')
      .eq('id', payload.membershipId)
      .eq('gym_id', payload.gymId)
      .maybeSingle();

    if (!ms) {
      notFound();
    }
    if (ms.plan_id && plans?.some((p) => p.id === ms.plan_id)) {
      defaultPlanId = ms.plan_id;
    }
    contextLabel = `Renew Your Membership (Expiring ${ms.end_date})`;
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div className="mx-auto max-w-2xl">
        <EnrollClient
          token={token}
          gymName={gym.name}
          gymCity={gym.city}
          gymPhone={gym.phone}
          memberName={member.full_name}
          contextLabel={contextLabel}
          plans={plans ?? []}
          defaultPlanId={defaultPlanId}
          alreadyConverted={alreadyConverted}
          justPaid={paid === '1'}
        />
      </div>
    </div>
  );
}
