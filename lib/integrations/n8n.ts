import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type {
  AutomationWebhookDeliveryRow,
  Database,
  Json,
} from '@/models/database';
import type { AutomationEventType } from '@/models/integration';

/**
 * Generates a new whsec_-prefixed outbound webhook signing secret.
 */
export function generateWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString('hex')}`;
}

/**
 * Masks a webhook signing secret for safe display in listings.
 */
export function maskWebhookSecret({ secret }: { secret: string }): string {
  if (secret.length <= 10) {
    return 'whsec_••••';
  }
  return `whsec_••••${secret.slice(-4)}`;
}

/**
 * Signs an outbound GymOS webhook payload using HMAC-SHA256 over `${timestamp}.${rawBody}`.
 */
export function signAutomationPayload({
  timestamp,
  rawBody,
  secret,
}: {
  timestamp: string;
  rawBody: string;
  secret: string;
}): string {
  const digest = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  return `sha256=${digest}`;
}

/**
 * Executes a single HTTP delivery attempt for an automation_webhook_deliveries row.
 */
export async function deliverWebhookAttempt({
  supabase,
  gymId,
  deliveryId,
}: {
  supabase: SupabaseClient<Database>;
  gymId: string;
  deliveryId: string;
}): Promise<AutomationWebhookDeliveryRow | null> {
  const { data: delivery } = await supabase
    .from('automation_webhook_deliveries')
    .select('*')
    .eq('id', deliveryId)
    .eq('gym_id', gymId)
    .maybeSingle();

  if (!delivery) {
    return null;
  }

  const { data: webhook } = await supabase
    .from('automation_webhooks')
    .select('*')
    .eq('id', delivery.webhook_id)
    .eq('gym_id', gymId)
    .maybeSingle();

  if (!webhook) {
    return null;
  }

  const timestamp = String(Math.floor(Date.now() / 1000));
  const rawBody = JSON.stringify(delivery.payload);
  const signature = signAutomationPayload({
    timestamp,
    rawBody,
    secret: webhook.secret,
  });

  const nextAttempt = delivery.attempt_count + 1;
  const attemptedAt = new Date().toISOString();

  try {
    const response = await fetch(webhook.endpoint_url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-GymOS-Event': delivery.event_type,
        'X-GymOS-Delivery-Id': delivery.event_id,
        'X-GymOS-Timestamp': timestamp,
        'X-GymOS-Signature': signature,
      },
      body: rawBody,
      signal: AbortSignal.timeout(8000),
    });

    const responseText = (await response.text()).slice(0, 500);
    const isSuccess = response.ok;
    const backoffSeconds = Math.min(3600, Math.pow(2, nextAttempt) * 30);
    const nextRetryAt = isSuccess
      ? null
      : new Date(Date.now() + backoffSeconds * 1000).toISOString();

    const { data: updated } = await supabase
      .from('automation_webhook_deliveries')
      .update({
        delivery_status: isSuccess ? 'delivered' : 'failed',
        attempt_count: nextAttempt,
        response_status: response.status,
        response_body: responseText,
        error_message: isSuccess ? null : `HTTP ${response.status}`,
        last_attempted_at: attemptedAt,
        next_retry_at: nextRetryAt,
      })
      .eq('id', delivery.id)
      .eq('gym_id', gymId)
      .select('*')
      .single();

    return updated ?? delivery;
  } catch (error) {
    const backoffSeconds = Math.min(3600, Math.pow(2, nextAttempt) * 30);
    const nextRetryAt = new Date(
      Date.now() + backoffSeconds * 1000,
    ).toISOString();

    const { data: updated } = await supabase
      .from('automation_webhook_deliveries')
      .update({
        delivery_status: 'failed',
        attempt_count: nextAttempt,
        error_message:
          error instanceof Error ? error.message : 'Network delivery error',
        last_attempted_at: attemptedAt,
        next_retry_at: nextRetryAt,
      })
      .eq('id', delivery.id)
      .eq('gym_id', gymId)
      .select('*')
      .single();

    return updated ?? delivery;
  }
}

/**
 * Dispatches a GymOS automation event to all active subscribed webhooks for the gym.
 * Failures are isolated and logged so core gym operations never fail if n8n is offline.
 */
export async function dispatchAutomationEvent({
  gymId,
  eventType,
  data,
}: {
  gymId: string;
  eventType: AutomationEventType | 'gymos.test';
  data: Record<string, unknown>;
}): Promise<void> {
  try {
    const admin = createSupabaseAdminClient();
    const { data: webhooks } = await admin
      .from('automation_webhooks')
      .select('id, subscribed_events')
      .eq('gym_id', gymId)
      .eq('is_active', true);

    const matching = (webhooks ?? []).filter(
      (wh) =>
        eventType === 'gymos.test' ||
        wh.subscribed_events.includes(eventType),
    );

    if (matching.length === 0) {
      return;
    }

    const eventId = `evt_${crypto.randomUUID()}`;
    const envelope = {
      id: eventId,
      event: eventType,
      gym_id: gymId,
      created_at: new Date().toISOString(),
      data,
    };

    for (const wh of matching) {
      const { data: delivery } = await admin
        .from('automation_webhook_deliveries')
        .insert({
          gym_id: gymId,
          webhook_id: wh.id,
          event_type: eventType,
          event_id: eventId,
          payload: envelope as unknown as Json,
          delivery_status: 'pending',
        })
        .select('id')
        .single();

      if (delivery) {
        await deliverWebhookAttempt({
          supabase: admin,
          gymId,
          deliveryId: delivery.id,
        });
      }
    }
  } catch (error) {
    console.error('Automation event dispatch error:', error);
  }
}
