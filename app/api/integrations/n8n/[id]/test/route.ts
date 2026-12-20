import crypto from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { deliverWebhookAttempt } from '@/lib/integrations/n8n';
import { checkRateLimit, rateLimitResponse } from '@/lib/security/rate-limit';
import type { Json } from '@/models/database';

const uuidSchema = z.string().uuid();

/**
 * POST /api/integrations/n8n/:id/test — Sends a signed test webhook event to verify n8n connectivity.
 */
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'integrations:manage',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const rateLimit = await checkRateLimit({
    key: `integrations:test:${auth.context.activeGym.id}`,
    limit: 15,
    windowSeconds: 60,
  });
  if (!rateLimit.allowed) {
    return rateLimitResponse({ result: rateLimit });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError({ message: 'Invalid webhook ID.', status: 400 });
  }

  const gymId = auth.context.activeGym.id;
  const supabase = await createSupabaseServerClient();

  const { data: webhook } = await supabase
    .from('automation_webhooks')
    .select('id, name')
    .eq('id', id)
    .eq('gym_id', gymId)
    .maybeSingle();

  if (!webhook) {
    return jsonError({ message: 'Webhook not found.', status: 404 });
  }

  const eventId = `evt_test_${crypto.randomUUID()}`;
  const envelope = {
    id: eventId,
    event: 'gymos.test',
    gym_id: gymId,
    created_at: new Date().toISOString(),
    data: {
      gym_name: auth.context.activeGym.name,
      webhook_name: webhook.name,
      message: 'Test event from GymOS n8n integration.',
    },
  };

  const { data: delivery, error } = await supabase
    .from('automation_webhook_deliveries')
    .insert({
      gym_id: gymId,
      webhook_id: webhook.id,
      event_type: 'gymos.test',
      event_id: eventId,
      payload: envelope as unknown as Json,
      delivery_status: 'pending',
    })
    .select('*')
    .single();

  if (error || !delivery) {
    return jsonError({
      message: error?.message ?? 'Unable to queue test delivery.',
      status: 500,
    });
  }

  const result = await deliverWebhookAttempt({
    supabase,
    gymId,
    deliveryId: delivery.id,
  });

  return NextResponse.json({ delivery: result ?? delivery });
}
