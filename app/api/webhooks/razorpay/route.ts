import crypto from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  deriveMembershipStatus,
  getTodayInTimezone,
  syncMemberStatus,
} from '@/lib/memberships/lifecycle';
import { verifyRazorpayWebhookSignature } from '@/lib/payments/razorpay';
import { issueImmutableReceipt } from '@/lib/payments/receipts';
import { dispatchAutomationEvent } from '@/lib/integrations/n8n';
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from '@/lib/security/rate-limit';
import type { PaymentRow } from '@/models/database';

type RazorpayWebhookPayload = {
  event?: string;
  payload?: {
    payment_link?: {
      entity?: {
        id?: string;
        amount_paid?: number;
        notes?: Record<string, string>;
      };
    };
    payment?: {
      entity?: {
        id?: string;
        amount?: number;
        notes?: Record<string, string>;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
      };
    };
  };
};

/**
 * POST /api/webhooks/razorpay — Verifies Razorpay HMAC signatures and processes payment events idempotently.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp({ request });
  const rateLimit = await checkRateLimit({
    key: `webhook:razorpay:${ip}`,
    limit: 120,
    windowSeconds: 60,
  });
  if (!rateLimit.allowed) {
    return rateLimitResponse({ result: rateLimit });
  }

  const env = getServerEnv();
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET;

  if (!webhookSecret) {
    return NextResponse.json(
      { error: 'Webhook secret not configured.' },
      { status: 500 },
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get('x-razorpay-signature');

  const isValid = verifyRazorpayWebhookSignature({
    rawBody,
    signature,
    secret: webhookSecret,
  });

  if (!isValid) {
    return NextResponse.json(
      { error: 'Invalid webhook signature.' },
      { status: 401 },
    );
  }

  let parsedPayload: RazorpayWebhookPayload;
  try {
    parsedPayload = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const eventType = parsedPayload.event ?? 'unknown';
  const payloadHash = crypto
    .createHash('sha256')
    .update(rawBody)
    .digest('hex');
  const eventId =
    request.headers.get('x-razorpay-event-id') || `${eventType}:${payloadHash}`;

  const admin = createSupabaseAdminClient();

  const { data: insertedEvent, error: eventErr } = await admin
    .from('webhook_events')
    .insert({
      provider: 'razorpay',
      event_id: eventId,
      event_type: eventType,
      payload_hash: payloadHash,
      processing_status: 'received',
    })
    .select('*')
    .single();

  if (eventErr) {
    const { data: existing } = await admin
      .from('webhook_events')
      .select('id, processing_status')
      .eq('provider', 'razorpay')
      .eq('event_id', eventId)
      .maybeSingle();

    if (existing?.processing_status === 'processed') {
      return NextResponse.json({ ok: true, deduplicated: true });
    }
  }

  try {
    const linkEntity = parsedPayload.payload?.payment_link?.entity;
    const paymentEntity = parsedPayload.payload?.payment?.entity;
    const refundEntity = parsedPayload.payload?.refund?.entity;

    const razorpayLinkId = linkEntity?.id ?? null;
    const razorpayPaymentId =
      paymentEntity?.id ?? refundEntity?.payment_id ?? null;
    const notePaymentId =
      linkEntity?.notes?.payment_id ?? paymentEntity?.notes?.payment_id ?? null;

    let paymentRow: PaymentRow | null = null;

    if (razorpayLinkId) {
      const { data } = await admin
        .from('payments')
        .select('*')
        .eq('razorpay_payment_link_id', razorpayLinkId)
        .maybeSingle();
      paymentRow = data;
    }

    if (!paymentRow && notePaymentId) {
      const { data } = await admin
        .from('payments')
        .select('*')
        .eq('id', notePaymentId)
        .maybeSingle();
      paymentRow = data;
    }

    if (!paymentRow && razorpayPaymentId) {
      const { data } = await admin
        .from('payments')
        .select('*')
        .eq('razorpay_payment_id', razorpayPaymentId)
        .maybeSingle();
      paymentRow = data;
    }

    if (!paymentRow) {
      if (insertedEvent) {
        await admin
          .from('webhook_events')
          .update({
            processing_status: 'ignored',
            processed_at: new Date().toISOString(),
          })
          .eq('id', insertedEvent.id);
      }

      return NextResponse.json({ ok: true, ignored: true });
    }

    const gymId = paymentRow.gym_id;
    const nowIso = new Date().toISOString();

    if (
      eventType === 'payment_link.paid' ||
      eventType === 'payment.captured'
    ) {
      if (paymentRow.payment_status !== 'successful') {
        const capturedAmount = paymentEntity?.amount
          ? Number((paymentEntity.amount / 100).toFixed(2))
          : linkEntity?.amount_paid
            ? Number((linkEntity.amount_paid / 100).toFixed(2))
            : Number(paymentRow.amount);

        const nextPaidAmount = Math.min(
          Number(paymentRow.amount),
          Number(paymentRow.paid_amount) + capturedAmount > Number(paymentRow.amount)
            ? Number(paymentRow.amount)
            : Math.max(Number(paymentRow.paid_amount), capturedAmount),
        );

        const { data: tx } = await admin
          .from('payment_transactions')
          .insert({
            gym_id: gymId,
            payment_id: paymentRow.id,
            transaction_type: 'payment',
            amount: capturedAmount,
            currency: paymentRow.currency,
            payment_method: 'razorpay_link',
            provider_reference: razorpayPaymentId ?? eventId,
            occurred_at: nowIso,
          })
          .select('*')
          .single();

        await admin
          .from('payments')
          .update({
            paid_amount: nextPaidAmount,
            payment_status: 'successful',
            razorpay_payment_id: razorpayPaymentId,
            paid_at: nowIso,
          })
          .eq('id', paymentRow.id);

        const [{ data: gym }, { data: member }] = await Promise.all([
          admin
            .from('gyms')
            .select('name, timezone')
            .eq('id', gymId)
            .maybeSingle(),
          admin
            .from('members')
            .select('full_name, phone, email')
            .eq('id', paymentRow.member_id)
            .maybeSingle(),
        ]);

        const today = getTodayInTimezone({
          timezone: gym?.timezone ?? 'Asia/Kolkata',
        });

        if (paymentRow.membership_id) {
          const { data: ms } = await admin
            .from('memberships')
            .select('end_date')
            .eq('id', paymentRow.membership_id)
            .maybeSingle();

          if (ms) {
            await admin
              .from('memberships')
              .update({
                status: deriveMembershipStatus({
                  storedStatus: 'active',
                  endDate: ms.end_date,
                  today,
                }),
              })
              .eq('id', paymentRow.membership_id);

            await admin
              .from('trials')
              .update({ status: 'converted', follow_up_status: 'converted' })
              .eq('gym_id', gymId)
              .eq('converted_membership_id', paymentRow.membership_id);
          }
        }

        await syncMemberStatus({
          supabase: admin,
          gymId,
          memberId: paymentRow.member_id,
          today,
        });

        const receipt = await issueImmutableReceipt({
          supabase: admin,
          gymId,
          paymentId: paymentRow.id,
          transactionId: tx?.id ?? null,
          paymentReference: razorpayPaymentId ?? razorpayLinkId ?? paymentRow.id,
        });

        await admin.from('audit_logs').insert({
          gym_id: gymId,
          action: 'payment.successful',
          entity_type: 'payment',
          entity_id: paymentRow.id,
          metadata: {
            razorpay_payment_id: razorpayPaymentId,
            receipt_number: receipt?.receipt_number ?? null,
          },
        });

        const appUrl = getServerEnv().NEXT_PUBLIC_APP_URL;

        await dispatchAutomationEvent({
          gymId,
          eventType: 'payment.successful',
          data: {
            payment_id: paymentRow.id,
            member_id: paymentRow.member_id,
            member_name: member?.full_name ?? null,
            member_phone: member?.phone ?? null,
            member_email: member?.email ?? null,
            gym_name: gym?.name ?? null,
            amount: nextPaidAmount,
            currency: paymentRow.currency,
            razorpay_payment_id: razorpayPaymentId,
            receipt_url: receipt ? `${appUrl}/receipts/${receipt.id}` : null,
          },
        });

        if (receipt) {
          await dispatchAutomationEvent({
            gymId,
            eventType: 'receipt.generated',
            data: {
              receipt_id: receipt.id,
              receipt_number: receipt.receipt_number,
              receipt_url: `${appUrl}/receipts/${receipt.id}`,
              payment_id: paymentRow.id,
              member_id: paymentRow.member_id,
              member_name: member?.full_name ?? null,
              member_phone: member?.phone ?? null,
              gym_name: gym?.name ?? null,
              amount: nextPaidAmount,
              currency: paymentRow.currency,
            },
          });
        }
      }
    } else if (eventType === 'payment_link.partially_paid') {
      const partialAmount = paymentEntity?.amount
        ? Number((paymentEntity.amount / 100).toFixed(2))
        : 0;

      if (partialAmount > 0 && paymentRow.payment_status !== 'successful') {
        const nextPaid = Math.min(
          Number(paymentRow.amount),
          Number((Number(paymentRow.paid_amount) + partialAmount).toFixed(2)),
        );

        await admin.from('payment_transactions').insert({
          gym_id: gymId,
          payment_id: paymentRow.id,
          transaction_type: 'partial_payment',
          amount: partialAmount,
          currency: paymentRow.currency,
          payment_method: 'razorpay_link',
          provider_reference: razorpayPaymentId ?? eventId,
          occurred_at: nowIso,
        });

        await admin
          .from('payments')
          .update({
            paid_amount: nextPaid,
            payment_status:
              nextPaid >= Number(paymentRow.amount)
                ? 'successful'
                : 'partially_paid',
            razorpay_payment_id: razorpayPaymentId,
          })
          .eq('id', paymentRow.id);
      }
    } else if (eventType === 'payment.failed') {
      if (paymentRow.payment_status === 'pending') {
        await admin
          .from('payments')
          .update({ payment_status: 'failed' })
          .eq('id', paymentRow.id);

        await admin.from('audit_logs').insert({
          gym_id: gymId,
          action: 'payment.failed',
          entity_type: 'payment',
          entity_id: paymentRow.id,
          metadata: { event_id: eventId },
        });

        await dispatchAutomationEvent({
          gymId,
          eventType: 'payment.failed',
          data: {
            payment_id: paymentRow.id,
            member_id: paymentRow.member_id,
            event_id: eventId,
          },
        });
      }
    } else if (
      eventType === 'payment_link.cancelled' ||
      eventType === 'payment_link.expired'
    ) {
      if (paymentRow.payment_status === 'pending') {
        await admin
          .from('payments')
          .update({ payment_status: 'cancelled' })
          .eq('id', paymentRow.id);
      }
    } else if (eventType === 'refund.processed' && refundEntity) {
      const refundAmount = refundEntity.amount
        ? Number((refundEntity.amount / 100).toFixed(2))
        : Number(paymentRow.paid_amount);

      if (paymentRow.payment_status !== 'refunded') {
        await admin.from('payment_transactions').insert({
          gym_id: gymId,
          payment_id: paymentRow.id,
          transaction_type: 'refund',
          amount: refundAmount,
          currency: paymentRow.currency,
          payment_method: paymentRow.payment_method,
          provider_reference: refundEntity.id ?? eventId,
          occurred_at: nowIso,
        });

        await admin
          .from('payments')
          .update({ payment_status: 'refunded' })
          .eq('id', paymentRow.id);

        await admin.from('audit_logs').insert({
          gym_id: gymId,
          action: 'payment.refunded',
          entity_type: 'payment',
          entity_id: paymentRow.id,
          metadata: {
            refund_id: refundEntity.id ?? null,
            refund_amount: refundAmount,
          },
        });

        await dispatchAutomationEvent({
          gymId,
          eventType: 'payment.refunded',
          data: {
            payment_id: paymentRow.id,
            member_id: paymentRow.member_id,
            refund_id: refundEntity.id ?? null,
            refund_amount: refundAmount,
          },
        });
      }
    }

    if (insertedEvent) {
      await admin
        .from('webhook_events')
        .update({
          gym_id: gymId,
          processing_status: 'processed',
          processed_at: nowIso,
        })
        .eq('id', insertedEvent.id);
    }

    return NextResponse.json({ ok: true, processed: true });
  } catch (error) {
    if (insertedEvent) {
      await admin
        .from('webhook_events')
        .update({
          processing_status: 'failed',
          error_message:
            error instanceof Error ? error.message : 'Webhook processing failed',
          processed_at: new Date().toISOString(),
        })
        .eq('id', insertedEvent.id);
    }

    return NextResponse.json(
      { error: 'Webhook processing error.' },
      { status: 500 },
    );
  }
}
