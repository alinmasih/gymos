import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import { dispatchAutomationEvent } from '@/lib/integrations/n8n';
import {
  calculateEndDate,
  deriveMembershipStatus,
  getTodayInTimezone,
  syncMemberStatus,
} from '@/lib/memberships/lifecycle';
import { convertTrialSchema } from '@/schemas/membership';

const uuidSchema = z.string().uuid();

/**
 * POST /api/trials/:id/convert — Converts a trial into a membership without duplicate overlaps.
 */
export async function POST(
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
    return jsonError({ message: 'Invalid trial ID.', status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = convertTrialSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid conversion payload.',
      status: 400,
    });
  }

  const supabase = await createSupabaseServerClient();
  const [{ data: trial }, { data: plan }] = await Promise.all([
    supabase
      .from('trials')
      .select('*')
      .eq('id', id)
      .eq('gym_id', auth.context.activeGym.id)
      .maybeSingle(),
    supabase
      .from('membership_plans')
      .select('*')
      .eq('id', parsed.data.planId)
      .eq('gym_id', auth.context.activeGym.id)
      .eq('status', 'active')
      .maybeSingle(),
  ]);

  if (!trial) {
    return jsonError({ message: 'Trial not found.', status: 404 });
  }

  if (trial.status === 'converted' || trial.status === 'cancelled') {
    return jsonError({
      message: `Trial has already been ${trial.status}.`,
      status: 409,
    });
  }

  if (!plan) {
    return jsonError({
      message: 'Selected membership plan is unavailable.',
      status: 404,
    });
  }

  const today = getTodayInTimezone({
    timezone: auth.context.activeGym.timezone,
  });

  const { data: existingMemberships } = await supabase
    .from('memberships')
    .select('id, status, start_date, end_date')
    .eq('gym_id', auth.context.activeGym.id)
    .eq('member_id', trial.member_id);

  const hasOverlap = (existingMemberships ?? []).some((ms) => {
    const derived = deriveMembershipStatus({
      storedStatus: ms.status,
      endDate: ms.end_date,
      today,
    });
    return derived === 'active' && ms.end_date >= parsed.data.startDate;
  });

  if (hasOverlap) {
    return jsonError({
      message:
        'Member already has an active membership overlapping this start date.',
      status: 409,
    });
  }

  const endDate = calculateEndDate({
    startDate: parsed.data.startDate,
    duration: plan.duration,
    durationUnit: plan.duration_unit,
  });

  const isImmediateActive = parsed.data.activationMode === 'offline_paid';
  const membershipStatus = isImmediateActive
    ? deriveMembershipStatus({
        storedStatus: 'active',
        endDate,
        today,
      })
    : 'pending_payment';

  const { data: membership, error: membershipErr } = await supabase
    .from('memberships')
    .insert({
      gym_id: auth.context.activeGym.id,
      member_id: trial.member_id,
      plan_id: plan.id,
      plan_name_snapshot: plan.name,
      price_snapshot: plan.price,
      currency_snapshot: plan.currency,
      duration_snapshot: plan.duration,
      duration_unit_snapshot: plan.duration_unit,
      start_date: parsed.data.startDate,
      end_date: endDate,
      status: membershipStatus,
      activation_mode: parsed.data.activationMode,
      created_by: auth.context.user.id,
    })
    .select('*')
    .single();

  if (membershipErr || !membership) {
    return jsonError({
      message: membershipErr?.message ?? 'Failed to create membership.',
      status: 500,
    });
  }

  const { data: updatedTrial } = await supabase
    .from('trials')
    .update({
      status: isImmediateActive ? 'converted' : trial.status,
      converted_membership_id: membership.id,
    })
    .eq('id', trial.id)
    .eq('gym_id', auth.context.activeGym.id)
    .select('*')
    .single();

  await syncMemberStatus({
    supabase,
    gymId: auth.context.activeGym.id,
    memberId: trial.member_id,
    today,
  });

  await recordAuditLog({
    gymId: auth.context.activeGym.id,
    userId: auth.context.user.id,
    action: isImmediateActive
      ? 'trial.converted'
      : 'trial.conversion_pending_payment',
    entityType: 'member',
    entityId: trial.member_id,
    metadata: {
      trial_id: trial.id,
      membership_id: membership.id,
      plan_name: plan.name,
    },
  });

  if (isImmediateActive) {
    await dispatchAutomationEvent({
      gymId: auth.context.activeGym.id,
      eventType: 'trial.converted',
      data: {
        trial_id: trial.id,
        member_id: trial.member_id,
        membership_id: membership.id,
        plan_name: plan.name,
      },
    });
  }

  await dispatchAutomationEvent({
    gymId: auth.context.activeGym.id,
    eventType: 'membership.created',
    data: {
      membership_id: membership.id,
      member_id: trial.member_id,
      plan_name: plan.name,
      start_date: membership.start_date,
      end_date: membership.end_date,
      status: membership.status,
    },
  });

  return NextResponse.json(
    { membership, trial: updatedTrial },
    { status: 201 },
  );
}
