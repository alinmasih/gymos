import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { getPublicEnv } from '@/lib/env';
import { recordAuditLog } from '@/lib/audit';
import { dispatchAutomationEvent } from '@/lib/integrations/n8n';
import { checkRateLimit, rateLimitResponse } from '@/lib/security/rate-limit';
import {
  deriveMembershipStatus,
  getTodayInTimezone,
  syncMemberStatus,
} from '@/lib/memberships/lifecycle';
import { createRazorpayPaymentLink } from '@/lib/payments/razorpay';
import { issueImmutableReceipt } from '@/lib/payments/receipts';
import { createPaymentSchema } from '@/schemas/payment';

/**
 * POST /api/payments/create-link — Generates a Razorpay Payment Link or records an immediate desk payment.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'payments:initiate',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const rateLimit = await checkRateLimit({
    key: `payments:create:${auth.context.activeGym.id}`,
    limit: 30,
    windowSeconds: 60,
  });
  if (!rateLimit.allowed) {
    return rateLimitResponse({ result: rateLimit });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = createPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid payment payload.',
      status: 400,
    });
  }

  const gymId = auth.context.activeGym.id;
  const supabase = await createSupabaseServerClient();

  const { data: member } = await supabase
    .from('members')
    .select('id, full_name, phone, email')
    .eq('id', parsed.data.memberId)
    .eq('gym_id', gymId)
    .maybeSingle();

  if (!member) {
    return jsonError({ message: 'Member not found in this gym.', status: 404 });
  }

  let membershipId: string | null = null;
  let description = `${auth.context.activeGym.name} Membership Payment`;

  if (parsed.data.membershipId) {
    const { data: membership } = await supabase
      .from('memberships')
      .select('id, member_id, plan_name_snapshot')
      .eq('id', parsed.data.membershipId)
      .eq('gym_id', gymId)
      .maybeSingle();

    if (!membership || membership.member_id !== member.id) {
      return jsonError({
        message: 'Selected membership does not belong to this member.',
        status: 400,
      });
    }

    membershipId = membership.id;
    description = `${auth.context.activeGym.name} — ${membership.plan_name_snapshot}`;
  }

  const isRazorpay = parsed.data.paymentMethod === 'razorpay_link';

  if (isRazorpay) {
    const { data: pendingPayment, error: insertErr } = await supabase
      .from('payments')
      .insert({
        gym_id: gymId,
        member_id: member.id,
        membership_id: membershipId,
        amount: parsed.data.amount,
        paid_amount: 0,
        currency: auth.context.activeGym.currency,
        payment_status: 'pending',
        payment_method: 'razorpay_link',
        notes: parsed.data.notes?.trim() || null,
        created_by: auth.context.user.id,
      })
      .select('*')
      .single();

    if (insertErr || !pendingPayment) {
      return jsonError({
        message: insertErr?.message ?? 'Failed to initialize payment record.',
        status: 500,
      });
    }

    try {
      const publicEnv = getPublicEnv();
      const link = await createRazorpayPaymentLink({
        amount: parsed.data.amount,
        currency: auth.context.activeGym.currency,
        description,
        customerName: member.full_name,
        customerPhone: member.phone,
        customerEmail: member.email,
        acceptPartial: parsed.data.acceptPartial,
        notes: {
          gym_id: gymId,
          payment_id: pendingPayment.id,
          member_id: member.id,
          ...(membershipId ? { membership_id: membershipId } : {}),
        },
        callbackUrl: `${publicEnv.NEXT_PUBLIC_APP_URL}/payments`,
      });

      const { data: updatedPayment } = await supabase
        .from('payments')
        .update({
          razorpay_payment_link_id: link.id,
          razorpay_payment_link_url: link.short_url,
        })
        .eq('id', pendingPayment.id)
        .eq('gym_id', gymId)
        .select('*')
        .single();

      await recordAuditLog({
        gymId,
        userId: auth.context.user.id,
        action: 'payment.link_created',
        entityType: 'payment',
        entityId: pendingPayment.id,
        metadata: {
          amount: parsed.data.amount,
          razorpay_payment_link_id: link.id,
        },
      });

      await dispatchAutomationEvent({
        gymId,
        eventType: 'payment.created',
        data: {
          payment_id: pendingPayment.id,
          member_id: member.id,
          amount: parsed.data.amount,
          currency: auth.context.activeGym.currency,
          payment_link_url: link.short_url,
        },
      });

      return NextResponse.json(
        { payment: updatedPayment ?? pendingPayment },
        { status: 201 },
      );
    } catch (error) {
      await supabase
        .from('payments')
        .update({ payment_status: 'failed' })
        .eq('id', pendingPayment.id)
        .eq('gym_id', gymId);

      return jsonError({
        message:
          error instanceof Error
            ? error.message
            : 'Unable to create Razorpay payment link.',
        status: 502,
      });
    }
  }

  // Offline / desk immediate payment
  const paidAt = new Date().toISOString();
  const { data: payment, error: offlineErr } = await supabase
    .from('payments')
    .insert({
      gym_id: gymId,
      member_id: member.id,
      membership_id: membershipId,
      amount: parsed.data.amount,
      paid_amount: parsed.data.amount,
      currency: auth.context.activeGym.currency,
      payment_status: 'successful',
      payment_method: parsed.data.paymentMethod,
      notes: parsed.data.notes?.trim() || null,
      created_by: auth.context.user.id,
      paid_at: paidAt,
    })
    .select('*')
    .single();

  if (offlineErr || !payment) {
    return jsonError({
      message: offlineErr?.message ?? 'Failed to record payment.',
      status: 500,
    });
  }

  const { data: tx } = await supabase
    .from('payment_transactions')
    .insert({
      gym_id: gymId,
      payment_id: payment.id,
      transaction_type: 'payment',
      amount: parsed.data.amount,
      currency: payment.currency,
      payment_method: parsed.data.paymentMethod,
      notes: parsed.data.notes?.trim() || null,
      recorded_by: auth.context.user.id,
      occurred_at: paidAt,
    })
    .select('*')
    .single();

  const today = getTodayInTimezone({
    timezone: auth.context.activeGym.timezone,
  });

  if (membershipId) {
    const { data: ms } = await supabase
      .from('memberships')
      .select('end_date')
      .eq('id', membershipId)
      .eq('gym_id', gymId)
      .maybeSingle();

    if (ms) {
      await supabase
        .from('memberships')
        .update({
          status: deriveMembershipStatus({
            storedStatus: 'active',
            endDate: ms.end_date,
            today,
          }),
        })
        .eq('id', membershipId)
        .eq('gym_id', gymId);

      await supabase
        .from('trials')
        .update({ status: 'converted' })
        .eq('gym_id', gymId)
        .eq('converted_membership_id', membershipId);
    }
  }

  await syncMemberStatus({
    supabase,
    gymId,
    memberId: member.id,
    today,
  });

  const receipt = await issueImmutableReceipt({
    supabase,
    gymId,
    paymentId: payment.id,
    transactionId: tx?.id ?? null,
    paymentReference: tx?.id ?? payment.id,
  });

  await recordAuditLog({
    gymId,
    userId: auth.context.user.id,
    action: 'payment.successful',
    entityType: 'payment',
    entityId: payment.id,
    metadata: {
      amount: payment.amount,
      method: payment.payment_method,
      receipt_number: receipt?.receipt_number ?? null,
    },
  });

  await dispatchAutomationEvent({
    gymId,
    eventType: 'payment.successful',
    data: {
      payment_id: payment.id,
      member_id: member.id,
      amount: payment.amount,
      currency: payment.currency,
      payment_method: payment.payment_method,
    },
  });

  if (receipt) {
    await dispatchAutomationEvent({
      gymId,
      eventType: 'receipt.generated',
      data: {
        receipt_id: receipt.id,
        receipt_number: receipt.receipt_number,
        payment_id: payment.id,
        member_id: member.id,
      },
    });
  }

  return NextResponse.json({ payment, receipt }, { status: 201 });
}
