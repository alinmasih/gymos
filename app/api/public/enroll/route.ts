import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getPublicEnv } from '@/lib/env';
import { verifyEnrollmentToken } from '@/lib/integrations/enrollment-token';
import {
  addDaysIso,
  calculateEndDate,
  getTodayInTimezone,
} from '@/lib/memberships/lifecycle';
import { createRazorpayPaymentLink } from '@/lib/payments/razorpay';
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from '@/lib/security/rate-limit';

const publicEnrollSchema = z.object({
  token: z.string().min(10),
  planId: z.string().uuid(),
});

/**
 * POST /api/public/enroll — Public endpoint for trial conversion or membership renewal checkout.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp({ request });
  const rateLimit = await checkRateLimit({
    key: `public:enroll:${ip}`,
    limit: 20,
    windowSeconds: 60,
  });
  if (!rateLimit.allowed) {
    return rateLimitResponse({ result: rateLimit });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 },
    );
  }

  const parsed = publicEnrollSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid enrollment request.' },
      { status: 400 },
    );
  }

  const payload = verifyEnrollmentToken({ token: parsed.data.token });
  if (!payload) {
    return NextResponse.json(
      { error: 'This enrollment link has expired or is invalid.' },
      { status: 401 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { gymId, memberId } = payload;

  const [{ data: gym }, { data: member }, { data: plan }] = await Promise.all([
    admin
      .from('gyms')
      .select('id, name, currency, timezone')
      .eq('id', gymId)
      .maybeSingle(),
    admin
      .from('members')
      .select('id, full_name, phone, email')
      .eq('id', memberId)
      .eq('gym_id', gymId)
      .maybeSingle(),
    admin
      .from('membership_plans')
      .select('*')
      .eq('id', parsed.data.planId)
      .eq('gym_id', gymId)
      .eq('status', 'active')
      .maybeSingle(),
  ]);

  if (!gym || !member || !plan) {
    return NextResponse.json(
      { error: 'Selected plan or member is not available.' },
      { status: 404 },
    );
  }

  const today = getTodayInTimezone({ timezone: gym.timezone });
  let startDate = today;
  let renewedFromId: string | null = null;

  if (payload.type === 'trial_enroll') {
    const { data: trial } = await admin
      .from('trials')
      .select('id, status')
      .eq('id', payload.trialId)
      .eq('gym_id', gymId)
      .maybeSingle();

    if (!trial) {
      return NextResponse.json({ error: 'Trial not found.' }, { status: 404 });
    }
    if (trial.status === 'converted') {
      return NextResponse.json(
        { error: 'This trial has already been converted.' },
        { status: 409 },
      );
    }
  } else {
    const { data: prevMs } = await admin
      .from('memberships')
      .select('id, end_date')
      .eq('id', payload.membershipId)
      .eq('gym_id', gymId)
      .maybeSingle();

    if (!prevMs) {
      return NextResponse.json(
        { error: 'Membership not found.' },
        { status: 404 },
      );
    }
    renewedFromId = prevMs.id;
    const nextDay = addDaysIso({ isoDate: prevMs.end_date, days: 1 });
    startDate = nextDay > today ? nextDay : today;
  }

  const endDate = calculateEndDate({
    startDate,
    duration: plan.duration,
    durationUnit: plan.duration_unit,
  });

  const { data: membership, error: msErr } = await admin
    .from('memberships')
    .insert({
      gym_id: gymId,
      member_id: memberId,
      plan_id: plan.id,
      plan_name_snapshot: plan.name,
      price_snapshot: plan.price,
      currency_snapshot: plan.currency,
      duration_snapshot: plan.duration,
      duration_unit_snapshot: plan.duration_unit,
      start_date: startDate,
      end_date: endDate,
      status: 'pending_payment',
      activation_mode: 'online_pending',
      renewed_from_id: renewedFromId,
    })
    .select('*')
    .single();

  if (msErr || !membership) {
    return NextResponse.json(
      { error: msErr?.message ?? 'Unable to initialize membership.' },
      { status: 500 },
    );
  }

  if (payload.type === 'trial_enroll') {
    await admin
      .from('trials')
      .update({ converted_membership_id: membership.id })
      .eq('id', payload.trialId)
      .eq('gym_id', gymId);
  }

  const { data: pendingPayment, error: payErr } = await admin
    .from('payments')
    .insert({
      gym_id: gymId,
      member_id: memberId,
      membership_id: membership.id,
      amount: plan.price,
      paid_amount: 0,
      currency: plan.currency,
      payment_status: 'pending',
      payment_method: 'razorpay_link',
      notes:
        payload.type === 'trial_enroll'
          ? `Trial conversion — ${plan.name}`
          : `Membership renewal — ${plan.name}`,
    })
    .select('*')
    .single();

  if (payErr || !pendingPayment) {
    return NextResponse.json(
      { error: payErr?.message ?? 'Unable to initialize payment.' },
      { status: 500 },
    );
  }

  try {
    const publicEnv = getPublicEnv();
    const link = await createRazorpayPaymentLink({
      amount: Number(plan.price),
      currency: plan.currency,
      description: `${gym.name} — ${plan.name}`,
      customerName: member.full_name,
      customerPhone: member.phone,
      customerEmail: member.email,
      acceptPartial: false,
      notes: {
        gym_id: gymId,
        payment_id: pendingPayment.id,
        member_id: memberId,
        membership_id: membership.id,
      },
      callbackUrl: `${publicEnv.NEXT_PUBLIC_APP_URL}/enroll/${parsed.data.token}?paid=1`,
    });

    await admin
      .from('payments')
      .update({
        razorpay_payment_link_id: link.id,
        razorpay_payment_link_url: link.short_url,
      })
      .eq('id', pendingPayment.id);

    return NextResponse.json({ paymentLinkUrl: link.short_url });
  } catch (error) {
    await admin
      .from('payments')
      .update({ payment_status: 'failed' })
      .eq('id', pendingPayment.id);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Unable to generate Razorpay payment link.',
      },
      { status: 502 },
    );
  }
}
