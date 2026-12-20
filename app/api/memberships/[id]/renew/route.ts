import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import { dispatchAutomationEvent } from '@/lib/integrations/n8n';
import {
  calculateEndDate,
  computeRenewalStartDate,
  deriveMembershipStatus,
  getTodayInTimezone,
  syncMemberStatus,
} from '@/lib/memberships/lifecycle';
import { renewMembershipSchema } from '@/schemas/membership';

const uuidSchema = z.string().uuid();

/**
 * POST /api/memberships/:id/renew — Renews an active or expired membership, retaining historical records.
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
    return jsonError({ message: 'Invalid membership ID.', status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = renewMembershipSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid renewal payload.',
      status: 400,
    });
  }

  const supabase = await createSupabaseServerClient();
  const { data: previous } = await supabase
    .from('memberships')
    .select('*')
    .eq('id', id)
    .eq('gym_id', auth.context.activeGym.id)
    .maybeSingle();

  if (!previous) {
    return jsonError({ message: 'Membership not found.', status: 404 });
  }

  if (previous.status === 'cancelled') {
    return jsonError({
      message: 'Cannot renew a cancelled membership directly.',
      status: 409,
    });
  }

  let planId = previous.plan_id;
  let planNameSnapshot = previous.plan_name_snapshot;
  let priceSnapshot = parsed.data.customPrice ?? Number(previous.price_snapshot);
  let currencySnapshot = previous.currency_snapshot;
  let durationSnapshot =
    parsed.data.customDuration ?? previous.duration_snapshot;
  let durationUnitSnapshot =
    parsed.data.customDurationUnit ?? previous.duration_unit_snapshot;

  if (parsed.data.planId) {
    const { data: plan } = await supabase
      .from('membership_plans')
      .select('*')
      .eq('id', parsed.data.planId)
      .eq('gym_id', auth.context.activeGym.id)
      .eq('status', 'active')
      .maybeSingle();

    if (!plan) {
      return jsonError({
        message: 'Selected membership plan is unavailable.',
        status: 404,
      });
    }

    planId = plan.id;
    planNameSnapshot = plan.name;
    priceSnapshot = parsed.data.customPrice ?? Number(plan.price);
    currencySnapshot = plan.currency;
    durationSnapshot = parsed.data.customDuration ?? plan.duration;
    durationUnitSnapshot =
      parsed.data.customDurationUnit ?? plan.duration_unit;
  }

  const today = getTodayInTimezone({
    timezone: auth.context.activeGym.timezone,
  });

  const startDate =
    parsed.data.startDate ??
    computeRenewalStartDate({ currentEndDate: previous.end_date, today });

  const endDate = calculateEndDate({
    startDate,
    duration: durationSnapshot,
    durationUnit: durationUnitSnapshot,
  });

  const initialStatus =
    parsed.data.activationMode === 'offline_paid'
      ? deriveMembershipStatus({ storedStatus: 'active', endDate, today })
      : 'pending_payment';

  const { data: renewed, error } = await supabase
    .from('memberships')
    .insert({
      gym_id: auth.context.activeGym.id,
      member_id: previous.member_id,
      plan_id: planId,
      plan_name_snapshot: planNameSnapshot,
      price_snapshot: priceSnapshot,
      currency_snapshot: currencySnapshot,
      duration_snapshot: durationSnapshot,
      duration_unit_snapshot: durationUnitSnapshot,
      start_date: startDate,
      end_date: endDate,
      status: initialStatus,
      activation_mode: parsed.data.activationMode,
      renewed_from_id: previous.id,
      created_by: auth.context.user.id,
    })
    .select('*')
    .single();

  if (error || !renewed) {
    return jsonError({
      message: error?.message ?? 'Failed to renew membership.',
      status: 500,
    });
  }

  await syncMemberStatus({
    supabase,
    gymId: auth.context.activeGym.id,
    memberId: previous.member_id,
    today,
  });

  await recordAuditLog({
    gymId: auth.context.activeGym.id,
    userId: auth.context.user.id,
    action: 'membership.renewed',
    entityType: 'member',
    entityId: previous.member_id,
    metadata: {
      previous_membership_id: previous.id,
      new_membership_id: renewed.id,
      plan_name: planNameSnapshot,
      start_date: startDate,
      end_date: endDate,
    },
  });

  await dispatchAutomationEvent({
    gymId: auth.context.activeGym.id,
    eventType: 'membership.renewed',
    data: {
      previous_membership_id: previous.id,
      membership_id: renewed.id,
      member_id: previous.member_id,
      plan_name: planNameSnapshot,
      start_date: startDate,
      end_date: endDate,
    },
  });

  return NextResponse.json({ membership: renewed }, { status: 201 });
}
