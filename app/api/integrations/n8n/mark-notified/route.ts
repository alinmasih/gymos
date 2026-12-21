import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { authorizeN8nRequest } from '@/lib/integrations/n8n-auth';

const markNotifiedSchema = z.object({
  type: z.enum([
    'trial_ended',
    'trial_follow_up',
    'membership_renewal_2d',
    'payment_reminder_3d',
  ]),
  gymId: z.string().uuid(),
  id: z.string().uuid(),
});

/**
 * POST /api/integrations/n8n/mark-notified
 * Updates follow-up / reminder timestamps in GymOS after n8n confirms WhatsApp delivery.
 */
export async function POST(request: NextRequest) {
  const authError = authorizeN8nRequest(request);
  if (authError) {
    return authError;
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

  const parsed = markNotifiedSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid payload.' },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();
  const { type, gymId, id } = parsed.data;

  if (type === 'trial_ended') {
    const { error } = await admin
      .from('trials')
      .update({
        follow_up_status: 'awaiting_response',
        trial_ended_notified_at: nowIso,
      })
      .eq('id', id)
      .eq('gym_id', gymId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (type === 'trial_follow_up') {
    const { data: trial } = await admin
      .from('trials')
      .select('follow_up_count')
      .eq('id', id)
      .eq('gym_id', gymId)
      .maybeSingle();

    if (!trial) {
      return NextResponse.json({ error: 'Trial not found.' }, { status: 404 });
    }

    const { error } = await admin
      .from('trials')
      .update({
        follow_up_status: 'no_response',
        last_follow_up_at: nowIso,
        follow_up_count: trial.follow_up_count + 1,
      })
      .eq('id', id)
      .eq('gym_id', gymId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (type === 'membership_renewal_2d') {
    const { error } = await admin
      .from('memberships')
      .update({ renewal_reminder_sent_at: nowIso })
      .eq('id', id)
      .eq('gym_id', gymId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  // payment_reminder_3d
  const { data: payment } = await admin
    .from('payments')
    .select('reminder_count')
    .eq('id', id)
    .eq('gym_id', gymId)
    .maybeSingle();

  if (!payment) {
    return NextResponse.json({ error: 'Payment not found.' }, { status: 404 });
  }

  const { error } = await admin
    .from('payments')
    .update({
      last_reminder_sent_at: nowIso,
      reminder_count: payment.reminder_count + 1,
    })
    .eq('id', id)
    .eq('gym_id', gymId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
