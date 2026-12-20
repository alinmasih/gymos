import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import {
  deriveTrialStatus,
  getTodayInTimezone,
  syncMemberStatus,
} from '@/lib/memberships/lifecycle';
import { updateTrialSchema } from '@/schemas/membership';

const uuidSchema = z.string().uuid();

/**
 * PATCH /api/trials/:id — Extends or cancels a trial for the active gym.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'trials:manage',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError({ message: 'Invalid trial ID.', status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = updateTrialSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid trial update.',
      status: 400,
    });
  }

  const supabase = await createSupabaseServerClient();
  const { data: trial } = await supabase
    .from('trials')
    .select('*')
    .eq('id', id)
    .eq('gym_id', auth.context.activeGym.id)
    .maybeSingle();

  if (!trial) {
    return jsonError({ message: 'Trial not found.', status: 404 });
  }

  if (trial.status === 'converted' || trial.status === 'cancelled') {
    return jsonError({
      message: `Cannot modify a ${trial.status} trial.`,
      status: 409,
    });
  }

  const today = getTodayInTimezone({
    timezone: auth.context.activeGym.timezone,
  });

  if (parsed.data.action === 'cancel') {
    const { data: updated, error } = await supabase
      .from('trials')
      .update({
        status: 'cancelled',
        notes:
          parsed.data.notes !== undefined
            ? parsed.data.notes.trim() || null
            : trial.notes,
      })
      .eq('id', trial.id)
      .eq('gym_id', auth.context.activeGym.id)
      .select('*')
      .single();

    if (error || !updated) {
      return jsonError({
        message: error?.message ?? 'Failed to cancel trial.',
        status: 500,
      });
    }

    await syncMemberStatus({
      supabase,
      gymId: auth.context.activeGym.id,
      memberId: trial.member_id,
      today,
    });

    await recordAuditLog({
      gymId: auth.context.activeGym.id,
      userId: auth.context.user.id,
      action: 'trial.cancelled',
      entityType: 'member',
      entityId: trial.member_id,
      metadata: { trial_id: trial.id },
    });

    return NextResponse.json({ trial: updated });
  }

  if (!parsed.data.newEndDate) {
    return jsonError({
      message: 'A new end date is required to extend a trial.',
      status: 400,
    });
  }

  if (parsed.data.newEndDate <= trial.end_date) {
    return jsonError({
      message: 'New trial end date must be after the current end date.',
      status: 400,
    });
  }

  const nextStatus = deriveTrialStatus({
    storedStatus: 'active',
    startDate: trial.start_date,
    endDate: parsed.data.newEndDate,
    today,
  });

  const { data: updated, error } = await supabase
    .from('trials')
    .update({
      end_date: parsed.data.newEndDate,
      status: nextStatus,
      notes:
        parsed.data.notes !== undefined
          ? parsed.data.notes.trim() || null
          : trial.notes,
    })
    .eq('id', trial.id)
    .eq('gym_id', auth.context.activeGym.id)
    .select('*')
    .single();

  if (error || !updated) {
    return jsonError({
      message: error?.message ?? 'Failed to extend trial.',
      status: 500,
    });
  }

  await syncMemberStatus({
    supabase,
    gymId: auth.context.activeGym.id,
    memberId: trial.member_id,
    today,
  });

  await recordAuditLog({
    gymId: auth.context.activeGym.id,
    userId: auth.context.user.id,
    action: 'trial.extended',
    entityType: 'member',
    entityId: trial.member_id,
    metadata: {
      trial_id: trial.id,
      previous_end_date: trial.end_date,
      new_end_date: updated.end_date,
    },
  });

  return NextResponse.json({ trial: updated });
}
