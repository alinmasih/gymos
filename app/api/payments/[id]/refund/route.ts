import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import { dispatchAutomationEvent } from '@/lib/integrations/n8n';
import { refundPaymentSchema } from '@/schemas/payment';

const uuidSchema = z.string().uuid();

/**
 * POST /api/payments/:id/refund — Records a separate refund transaction while retaining original payment & receipt history.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'payments:view_reports',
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

  const parsed = refundPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid refund payload.',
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
    payment.payment_status !== 'successful' &&
    payment.payment_status !== 'partially_paid'
  ) {
    return jsonError({
      message: `Cannot refund a ${payment.payment_status} payment.`,
      status: 409,
    });
  }

  const paidAmount = Number(payment.paid_amount);
  if (parsed.data.amount > paidAmount + 0.001) {
    return jsonError({
      message: `Refund amount cannot exceed paid amount (${payment.currency} ${paidAmount.toFixed(2)}).`,
      status: 400,
    });
  }

  const nowIso = new Date().toISOString();

  const { data: refundTx, error: txErr } = await supabase
    .from('payment_transactions')
    .insert({
      gym_id: gymId,
      payment_id: payment.id,
      transaction_type: 'refund',
      amount: parsed.data.amount,
      currency: payment.currency,
      payment_method: payment.payment_method,
      provider_reference: parsed.data.providerReference?.trim() || null,
      notes: parsed.data.notes,
      recorded_by: auth.context.user.id,
      occurred_at: nowIso,
    })
    .select('*')
    .single();

  if (txErr || !refundTx) {
    return jsonError({
      message: txErr?.message ?? 'Failed to record refund transaction.',
      status: 500,
    });
  }

  const { data: updatedPayment, error: updErr } = await supabase
    .from('payments')
    .update({ payment_status: 'refunded' })
    .eq('id', payment.id)
    .eq('gym_id', gymId)
    .select('*')
    .single();

  if (updErr || !updatedPayment) {
    return jsonError({
      message: updErr?.message ?? 'Failed to update payment status.',
      status: 500,
    });
  }

  await recordAuditLog({
    gymId,
    userId: auth.context.user.id,
    action: 'payment.refunded',
    entityType: 'payment',
    entityId: payment.id,
    metadata: {
      refund_amount: parsed.data.amount,
      refund_transaction_id: refundTx.id,
      reason: parsed.data.notes,
    },
  });

  await dispatchAutomationEvent({
    gymId,
    eventType: 'payment.refunded',
    data: {
      payment_id: payment.id,
      member_id: payment.member_id,
      refund_amount: parsed.data.amount,
      refund_transaction_id: refundTx.id,
      reason: parsed.data.notes,
    },
  });

  return NextResponse.json({
    payment: updatedPayment,
    refundTransaction: refundTx,
  });
}
