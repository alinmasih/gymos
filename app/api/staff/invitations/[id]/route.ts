import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';

const uuidSchema = z.string().uuid();

/**
 * PATCH /api/staff/invitations/:id — Revokes a pending staff invitation.
 */
export async function PATCH(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiTenant({ requiredPermission: 'staff:manage' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError({ message: 'Invalid invitation ID.', status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const gymId = auth.context.activeGym.id;

  const { data: updated, error } = await supabase
    .from('staff_invitations')
    .update({ status: 'revoked' })
    .eq('id', id)
    .eq('gym_id', gymId)
    .eq('status', 'pending')
    .select('*')
    .maybeSingle();

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  if (!updated) {
    return jsonError({
      message: 'Pending invitation not found.',
      status: 404,
    });
  }

  await recordAuditLog({
    gymId,
    userId: auth.context.user.id,
    action: 'staff.invitation_revoked',
    entityType: 'staff_invitation',
    entityId: updated.id,
    metadata: { email: updated.email },
  });

  return NextResponse.json({ invitation: updated });
}
