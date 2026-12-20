import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import {
  generateWebhookSecret,
  maskWebhookSecret,
} from '@/lib/integrations/n8n';
import { createWebhookSchema } from '@/schemas/integration';

/**
 * GET /api/integrations/n8n — Lists masked n8n webhooks and recent delivery logs for the active gym.
 */
export async function GET() {
  const auth = await authorizeApiTenant({
    requiredPermission: 'integrations:manage',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const supabase = await createSupabaseServerClient();
  const gymId = auth.context.activeGym.id;

  const [{ data: webhooks, error }, { data: deliveries }] = await Promise.all([
    supabase
      .from('automation_webhooks')
      .select('*')
      .eq('gym_id', gymId)
      .order('created_at', { ascending: false }),
    supabase
      .from('automation_webhook_deliveries')
      .select('*')
      .eq('gym_id', gymId)
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  const safeWebhooks = (webhooks ?? []).map((wh) => ({
    id: wh.id,
    gym_id: wh.gym_id,
    name: wh.name,
    endpoint_url: wh.endpoint_url,
    secret_preview: maskWebhookSecret({ secret: wh.secret }),
    subscribed_events: wh.subscribed_events,
    is_active: wh.is_active,
    created_at: wh.created_at,
    updated_at: wh.updated_at,
  }));

  return NextResponse.json({
    webhooks: safeWebhooks,
    deliveries: deliveries ?? [],
  });
}

/**
 * POST /api/integrations/n8n — Creates an HTTPS webhook destination and returns the signing secret once.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'integrations:manage',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = createWebhookSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid webhook configuration.',
      status: 400,
    });
  }

  const gymId = auth.context.activeGym.id;
  const secret = generateWebhookSecret();
  const supabase = await createSupabaseServerClient();

  const { data: webhook, error } = await supabase
    .from('automation_webhooks')
    .insert({
      gym_id: gymId,
      name: parsed.data.name,
      endpoint_url: parsed.data.endpointUrl,
      secret,
      subscribed_events: parsed.data.subscribedEvents,
      is_active: parsed.data.isActive,
      created_by: auth.context.user.id,
    })
    .select('*')
    .single();

  if (error || !webhook) {
    return jsonError({
      message: error?.message ?? 'Unable to create webhook.',
      status: 500,
    });
  }

  await recordAuditLog({
    gymId,
    userId: auth.context.user.id,
    action: 'integration.webhook_created',
    entityType: 'automation_webhook',
    entityId: webhook.id,
    metadata: {
      name: webhook.name,
      events: webhook.subscribed_events,
    },
  });

  return NextResponse.json(
    {
      webhook: {
        id: webhook.id,
        gym_id: webhook.gym_id,
        name: webhook.name,
        endpoint_url: webhook.endpoint_url,
        secret_preview: maskWebhookSecret({ secret: webhook.secret }),
        subscribed_events: webhook.subscribed_events,
        is_active: webhook.is_active,
        created_at: webhook.created_at,
        updated_at: webhook.updated_at,
      },
      signingSecret: secret,
    },
    { status: 201 },
  );
}
