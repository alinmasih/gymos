import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import {
  generateWebhookSecret,
  maskWebhookSecret,
} from '@/lib/integrations/n8n';
import type { AutomationWebhookUpdate } from '@/models/database';
import { updateWebhookSchema } from '@/schemas/integration';

const uuidSchema = z.string().uuid();

/**
 * PATCH /api/integrations/n8n/:id — Updates a webhook endpoint, event subscriptions, or rotates its secret.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'integrations:manage',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError({ message: 'Invalid webhook ID.', status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = updateWebhookSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid webhook update.',
      status: 400,
    });
  }

  const updates: AutomationWebhookUpdate = {};
  let rotatedSecret: string | undefined;

  if (parsed.data.name !== undefined) {
    updates.name = parsed.data.name;
  }
  if (parsed.data.endpointUrl !== undefined) {
    updates.endpoint_url = parsed.data.endpointUrl;
  }
  if (parsed.data.subscribedEvents !== undefined) {
    updates.subscribed_events = parsed.data.subscribedEvents;
  }
  if (parsed.data.isActive !== undefined) {
    updates.is_active = parsed.data.isActive;
  }
  if (parsed.data.rotateSecret) {
    rotatedSecret = generateWebhookSecret();
    updates.secret = rotatedSecret;
  }

  if (Object.keys(updates).length === 0) {
    return jsonError({ message: 'No fields provided to update.', status: 400 });
  }

  const gymId = auth.context.activeGym.id;
  const supabase = await createSupabaseServerClient();

  const { data: updated, error } = await supabase
    .from('automation_webhooks')
    .update(updates)
    .eq('id', id)
    .eq('gym_id', gymId)
    .select('*')
    .maybeSingle();

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  if (!updated) {
    return jsonError({ message: 'Webhook not found.', status: 404 });
  }

  await recordAuditLog({
    gymId,
    userId: auth.context.user.id,
    action: rotatedSecret
      ? 'integration.webhook_secret_rotated'
      : 'integration.webhook_updated',
    entityType: 'automation_webhook',
    entityId: updated.id,
    metadata: { updated_fields: Object.keys(updates) },
  });

  return NextResponse.json({
    webhook: {
      id: updated.id,
      gym_id: updated.gym_id,
      name: updated.name,
      endpoint_url: updated.endpoint_url,
      secret_preview: maskWebhookSecret({ secret: updated.secret }),
      subscribed_events: updated.subscribed_events,
      is_active: updated.is_active,
      created_at: updated.created_at,
      updated_at: updated.updated_at,
    },
    ...(rotatedSecret ? { signingSecret: rotatedSecret } : {}),
  });
}

/**
 * DELETE /api/integrations/n8n/:id — Deletes a configured webhook endpoint.
 */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'integrations:manage',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError({ message: 'Invalid webhook ID.', status: 400 });
  }

  const gymId = auth.context.activeGym.id;
  const supabase = await createSupabaseServerClient();

  const { data: deleted, error } = await supabase
    .from('automation_webhooks')
    .delete()
    .eq('id', id)
    .eq('gym_id', gymId)
    .select('id, name')
    .maybeSingle();

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  if (!deleted) {
    return jsonError({ message: 'Webhook not found.', status: 404 });
  }

  await recordAuditLog({
    gymId,
    userId: auth.context.user.id,
    action: 'integration.webhook_deleted',
    entityType: 'automation_webhook',
    entityId: deleted.id,
    metadata: { name: deleted.name },
  });

  return NextResponse.json({ deleted: true });
}
