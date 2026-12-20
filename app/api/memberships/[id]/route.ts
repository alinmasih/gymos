import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import {
  deriveMembershipStatus,
  getTodayInTimezone,
  syncMemberStatus,
} from '@/lib/memberships/lifecycle';

const uuidSchema = z.string().uuid();
const patchSchema = z.object({
  action: z.enum(['activate', 'cancel']),
});

/**
 * PATCH /api/memberships/:id — Activates a pending membership or cancels an existing membership.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'memberships:create',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError({ message: 'Invalid membership ID.', status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({ message: 'Invalid membership action.', status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: membership } = await supabase
    .from('memberships')
    .select('*')
    .eq('id', id)
    .eq('gym_id', auth.context.activeGym.id)
    .maybeSingle();

  if (!membership) {
    return jsonError({ message: 'Membership not found.', status: 404 });
  }

  const today = getTodayInTimezone({
    timezone: auth.context.activeGym.timezone,
  });

  if (parsed.data.action === 'activate') {
    if (membership.status !== 'pending_payment') {
      return jsonError({
        message: 'Only pending_payment memberships can be activated.',
        status: 409,
      });
    }

    const nextStatus = deriveMembershipStatus({
      storedStatus: 'active',
      endDate: membership.end_date,
      today,
    });

    const { data: updated, error } = await supabase
      .from('memberships')
      .update({ status: nextStatus })
      .eq('id', membership.id)
      .eq('gym_id', auth.context.activeGym.id)
      .select('*')
      .single();

    if (error || !updated) {
      return jsonError({
        message: error?.message ?? 'Unable to activate membership.',
        status: 500,
      });
    }

    await supabase
      .from('trials')
      .update({ status: 'converted' })
      .eq('gym_id', auth.context.activeGym.id)
      .eq('converted_membership_id', membership.id);

    await syncMemberStatus({
      supabase,
      gymId: auth.context.activeGym.id,
      memberId: membership.member_id,
      today,
    });

    await recordAuditLog({
      gymId: auth.context.activeGym.id,
      userId: auth.context.user.id,
      action: 'membership.activated',
      entityType: 'member',
      entityId: membership.member_id,
      metadata: { membership_id: membership.id },
    });

    return NextResponse.json({ membership: updated });
  }

  if (membership.status === 'cancelled') {
    return jsonError({
      message: 'Membership is already cancelled.',
      status: 409,
    });
  }

  const { data: cancelled, error } = await supabase
    .from('memberships')
    .update({ status: 'cancelled' })
    .eq('id', membership.id)
    .eq('gym_id', auth.context.activeGym.id)
    .select('*')
    .single();

  if (error || !cancelled) {
    return jsonError({
      message: error?.message ?? 'Unable to cancel membership.',
      status: 500,
    });
  }

  await syncMemberStatus({
    supabase,
    gymId: auth.context.activeGym.id,
    memberId: membership.member_id,
    today,
  });

  await recordAuditLog({
    gymId: auth.context.activeGym.id,
    userId: auth.context.user.id,
    action: 'membership.cancelled',
    entityType: 'member',
    entityId: membership.member_id,
    metadata: { membership_id: membership.id },
  });

  return NextResponse.json({ membership: cancelled });
}
