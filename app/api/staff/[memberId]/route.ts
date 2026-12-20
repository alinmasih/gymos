import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import type { GymMemberUpdate } from '@/models/database';
import { updateStaffMemberSchema } from '@/schemas/staff';

const uuidSchema = z.string().uuid();

/**
 * PATCH /api/staff/:memberId — Updates staff role, custom permissions, or active/inactive status.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ memberId: string }> },
) {
  const auth = await authorizeApiTenant({ requiredPermission: 'staff:manage' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { memberId } = await context.params;
  if (!uuidSchema.safeParse(memberId).success) {
    return jsonError({ message: 'Invalid staff member ID.', status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = updateStaffMemberSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid staff update.',
      status: 400,
    });
  }

  const gymId = auth.context.activeGym.id;
  const supabase = await createSupabaseServerClient();

  const { data: target } = await supabase
    .from('gym_members')
    .select('*')
    .eq('id', memberId)
    .eq('gym_id', gymId)
    .maybeSingle();

  if (!target) {
    return jsonError({ message: 'Staff member not found.', status: 404 });
  }

  const updates: GymMemberUpdate = {};
  if (parsed.data.role !== undefined) {
    updates.role = parsed.data.role;
  }
  if (parsed.data.permissions !== undefined) {
    updates.permissions = parsed.data.permissions;
  }
  if (parsed.data.status !== undefined) {
    updates.status = parsed.data.status;
  }

  if (Object.keys(updates).length === 0) {
    return jsonError({ message: 'No fields provided to update.', status: 400 });
  }

  const { data: updated, error } = await supabase
    .from('gym_members')
    .update(updates)
    .eq('id', target.id)
    .eq('gym_id', gymId)
    .select('*')
    .single();

  if (error || !updated) {
    return jsonError({
      message: error?.message ?? 'Unable to update staff member.',
      status: 400,
    });
  }

  const action =
    parsed.data.status === 'inactive'
      ? 'staff.deactivated'
      : parsed.data.status === 'active' && target.status === 'inactive'
        ? 'staff.reactivated'
        : parsed.data.permissions !== undefined
          ? 'staff.permissions_updated'
          : 'staff.role_updated';

  await recordAuditLog({
    gymId,
    userId: auth.context.user.id,
    action,
    entityType: 'gym_member',
    entityId: updated.id,
    metadata: {
      target_user_id: updated.user_id,
      role: updated.role,
      status: updated.status,
      custom_permissions: updated.permissions,
    },
  });

  return NextResponse.json({ staffMember: updated });
}
