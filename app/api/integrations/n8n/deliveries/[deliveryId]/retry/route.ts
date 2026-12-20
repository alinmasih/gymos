import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { deliverWebhookAttempt } from '@/lib/integrations/n8n';

const uuidSchema = z.string().uuid();

/**
 * POST /api/integrations/n8n/deliveries/:deliveryId/retry — Retries a failed webhook delivery.
 */
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ deliveryId: string }> },
) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'integrations:manage',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { deliveryId } = await context.params;
  if (!uuidSchema.safeParse(deliveryId).success) {
    return jsonError({ message: 'Invalid delivery ID.', status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const updated = await deliverWebhookAttempt({
    supabase,
    gymId: auth.context.activeGym.id,
    deliveryId,
  });

  if (!updated) {
    return jsonError({ message: 'Delivery record not found.', status: 404 });
  }

  return NextResponse.json({ delivery: updated });
}
