import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import { dispatchAutomationEvent } from '@/lib/integrations/n8n';
import {
  deriveMembershipStatus,
  getTodayInTimezone,
  syncMemberStatus,
} from '@/lib/memberships/lifecycle';
import { issueImmutableReceipt } from '@/lib/payments/receipts';
import type { ReceiptRow } from '@/models/database';
import { partialPaymentSchema } from '@/schemas/payment';

const uuidSchema = z.string().uuid();

/**
 * POST /api/payments/:id/partial — Records a partial or remaining-balance payment.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'payments:initiate',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError({ message: 'Invalid payment ID.', status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = partialPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid partial payment.',
      status: 400,
    });
  }

  const gymId = auth.context.activeGym.id;
  const supabase = await createSupabaseServerClient();

  const { data: payment } = await supabase
    .from('payments')
    .select('*')
    .eq('id', id)
    .eq('gym_id', gymId)
    .maybeSingle();

  if (!payment) {
    return jsonError({ message: 'Payment not found.', status: 404 });
  }

  if (
    payment.payment_status !== 'pending' &&
    payment.payment_status !== 'partially_paid'
  ) {
    return jsonError({
      message: `Cannot record partial payment on a ${payment.payment_status} payment.`,
      status: 409,
    });
  }

  const totalAmount = Number(payment.amount);
  const currentPaid = Number(payment.paid_amount);
  const remaining = Math.max(0, Number((totalAmount - currentPaid).toFixed(2)));

  if (parsed.data.amount > remaining + 0.001) {
    return jsonError({
      message: `Amount exceeds remaining balance of ${payment.currency} ${remaining.toFixed(2)}.`,
      status: 400,
    });
  }

  const nextPaidAmount = Number((currentPaid + parsed.data.amount).toFixed(2));
  const isNowFull = nextPaidAmount >= totalAmount - 0.001;
  const nextStatus = isNowFull ? 'successful' : 'partially_paid';
  const nowIso = new Date().toISOString();

  const { data: tx, error: txErr } = await supabase
    .from('payment_transactions')
    .insert({
      gym_id: gymId,
      payment_id: payment.id,
      transaction_type: isNowFull ? 'payment' : 'partial_payment',
      amount: parsed.data.amount,
      currency: payment.currency,
      payment_method: parsed.data.paymentMethod,
      provider_reference: parsed.data.providerReference?.trim() || null,
      notes: parsed.data.notes?.trim() || null,
      recorded_by: auth.context.user.id,
      occurred_at: nowIso,
    })
    .select('*')
    .single();

  if (txErr || !tx) {
    return jsonError({
      message: txErr?.message ?? 'Failed to record payment transaction.',
      status: 500,
    });
  }

  const { data: updatedPayment, error: updErr } = await supabase
    .from('payments')
    .update({
      paid_amount: nextPaidAmount,
      payment_status: nextStatus,
      paid_at: isNowFull ? nowIso : payment.paid_at,
    })
    .eq('id', payment.id)
    .eq('gym_id', gymId)
    .select('*')
    .single();

  if (updErr || !updatedPayment) {
    return jsonError({
      message: updErr?.message ?? 'Failed to update payment balance.',
      status: 500,
    });
  }

  let receipt: ReceiptRow | null = null;
  if (isNowFull) {
    const today = getTodayInTimezone({
      timezone: auth.context.activeGym.timezone,
    });

    if (payment.membership_id) {
      const { data: ms } = await supabase
        .from('memberships')
        .select('end_date')
        .eq('id', payment.membership_id)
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
          .eq('id', payment.membership_id)
          .eq('gym_id', gymId);

        await supabase
          .from('trials')
          .update({ status: 'converted' })
          .eq('gym_id', gymId)
          .eq('converted_membership_id', payment.membership_id);
      }
    }

    await syncMemberStatus({
      supabase,
      gymId,
      memberId: payment.member_id,
      today,
    });

    receipt = await issueImmutableReceipt({
      supabase,
      gymId,
      paymentId: payment.id,
      transactionId: tx.id,
      paymentReference: tx.provider_reference ?? tx.id,
    });
  }

  await recordAuditLog({
    gymId,
    userId: auth.context.user.id,
    action: isNowFull ? 'payment.successful' : 'payment.partial_recorded',
    entityType: 'payment',
    entityId: payment.id,
    metadata: {
      installment_amount: parsed.data.amount,
      paid_amount: nextPaidAmount,
      status: nextStatus,
    },
  });

  if (isNowFull) {
    await dispatchAutomationEvent({
      gymId,
      eventType: 'payment.successful',
      data: {
        payment_id: payment.id,
        member_id: payment.member_id,
        amount: totalAmount,
        currency: payment.currency,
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
          member_id: payment.member_id,
        },
      });
    }
  }

  return NextResponse.json({
    payment: updatedPayment,
    transaction: tx,
    receipt,
  });
}
