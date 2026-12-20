import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import type { MembershipPlanUpdate } from '@/models/database';
import { updateMembershipPlanSchema } from '@/schemas/membership';

const uuidSchema = z.string().uuid();

/**
 * PATCH /api/plans/:id — Updates or activates/deactivates a gym membership plan.
 * Historical memberships keep their plan/price snapshots unchanged.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiTenant({ requiredPermission: 'plans:manage' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError({ message: 'Invalid plan ID.', status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = updateMembershipPlanSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid plan update.',
      status: 400,
    });
  }

  const updates: MembershipPlanUpdate = {};
  if (parsed.data.name !== undefined) {
    updates.name = parsed.data.name;
  }
  if (parsed.data.description !== undefined) {
    updates.description = parsed.data.description?.trim() || null;
  }
  if (parsed.data.duration !== undefined) {
    updates.duration = parsed.data.duration;
  }
  if (parsed.data.durationUnit !== undefined) {
    updates.duration_unit = parsed.data.durationUnit;
  }
  if (parsed.data.price !== undefined) {
    updates.price = parsed.data.price;
  }
  if (parsed.data.currency !== undefined) {
    updates.currency = parsed.data.currency;
  }
  if (parsed.data.features !== undefined) {
    updates.features = parsed.data.features;
  }
  if (parsed.data.status !== undefined) {
    updates.status = parsed.data.status;
  }

  if (Object.keys(updates).length === 0) {
    return jsonError({ message: 'No fields provided to update.', status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: plan, error } = await supabase
    .from('membership_plans')
    .update(updates)
    .eq('id', id)
    .eq('gym_id', auth.context.activeGym.id)
    .select('*')
    .maybeSingle();

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  if (!plan) {
    return jsonError({ message: 'Membership plan not found.', status: 404 });
  }

  await recordAuditLog({
    gymId: auth.context.activeGym.id,
    userId: auth.context.user.id,
    action: 'plan.updated',
    entityType: 'membership_plan',
    entityId: plan.id,
    metadata: { updated_fields: Object.keys(updates), status: plan.status },
  });

  return NextResponse.json({ plan });
}
