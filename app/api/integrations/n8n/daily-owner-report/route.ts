import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { authorizeN8nRequest } from '@/lib/integrations/n8n-auth';
import {
  addDaysIso,
  getTodayInTimezone,
} from '@/lib/memberships/lifecycle';

/**
 * GET /api/integrations/n8n/daily-owner-report
 * Returns today's gym summary for the daily WhatsApp owner report:
 * new trials, trial-to-member conversions, no-response trials, expiring/expired plans, and fees paid.
 */
export async function GET(request: NextRequest) {
  const authError = authorizeN8nRequest(request);
  if (authError) {
    return authError;
  }

  const requestedGymId = request.nextUrl.searchParams.get('gymId');
  const admin = createSupabaseAdminClient();

  let gymsQuery = admin
    .from('gyms')
    .select('id, name, phone, email, timezone, currency, owner_id');
  if (requestedGymId) {
    gymsQuery = gymsQuery.eq('id', requestedGymId);
  }
  const { data: gyms, error: gymsErr } = await gymsQuery;

  if (gymsErr) {
    return NextResponse.json({ error: gymsErr.message }, { status: 500 });
  }

  const reports: Array<Record<string, unknown>> = [];

  for (const gym of gyms ?? []) {
    const today = getTodayInTimezone({ timezone: gym.timezone });
    const twoDaysAhead = addDaysIso({ isoDate: today, days: 2 });

    const [
      { data: ownerProfile },
      { data: trials },
      { data: memberships },
      { data: payments },
    ] = await Promise.all([
      admin
        .from('profiles')
        .select('phone, email')
        .eq('id', gym.owner_id)
        .maybeSingle(),
      admin
        .from('trials')
        .select('id, status, follow_up_status, created_at, updated_at, members (full_name)')
        .eq('gym_id', gym.id),
      admin
        .from('memberships')
        .select('id, status, end_date, plan_name_snapshot, members (full_name)')
        .eq('gym_id', gym.id),
      admin
        .from('payments')
        .select('id, paid_amount, payment_status, paid_at')
        .eq('gym_id', gym.id)
        .eq('payment_status', 'successful')
        .not('paid_at', 'is', null),
    ]);

    const newTrialsToday = (trials ?? []).filter(
      (t) => t.created_at.slice(0, 10) === today,
    );
    const trialConversionsToday = (trials ?? []).filter(
      (t) => t.status === 'converted' && t.updated_at.slice(0, 10) === today,
    );
    const trialNoResponse = (trials ?? []).filter(
      (t) => t.status === 'expired' && t.follow_up_status === 'no_response',
    );
    const expiringIn2Days = (memberships ?? []).filter(
      (m) => m.status === 'active' && m.end_date <= twoDaysAhead && m.end_date >= today,
    );
    const expiredToday = (memberships ?? []).filter(
      (m) => m.status === 'expired' && m.end_date === today,
    );
    const feesPaidToday = (payments ?? []).filter(
      (p) => p.paid_at && p.paid_at.slice(0, 10) === today,
    );

    const feesPaidTotal = feesPaidToday.reduce(
      (sum, p) => sum + Number(p.paid_amount ?? 0),
      0,
    );

    const getName = (m: unknown): string => {
      const row = Array.isArray(m) ? m[0] : m;
      return (row as { full_name?: string } | null)?.full_name ?? 'Member';
    };

    reports.push({
      gym_id: gym.id,
      gym_name: gym.name,
      owner_phone: ownerProfile?.phone || gym.phone,
      owner_email: ownerProfile?.email || gym.email,
      date: today,
      currency: gym.currency,
      new_trials_count: newTrialsToday.length,
      new_trial_names: newTrialsToday.map((t) => getName(t.members)),
      trial_conversions_count: trialConversionsToday.length,
      trial_conversion_names: trialConversionsToday.map((t) =>
        getName(t.members),
      ),
      trial_no_response_count: trialNoResponse.length,
      trial_no_response_names: trialNoResponse.map((t) => getName(t.members)),
      expiring_soon_count: expiringIn2Days.length,
      expired_today_count: expiredToday.length,
      fees_paid_today_count: feesPaidToday.length,
      fees_paid_today_total: feesPaidTotal,
    });
  }

  return NextResponse.json({ reports });
}
