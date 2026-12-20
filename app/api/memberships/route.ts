import { NextResponse, type NextRequest } from 'next/server';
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
import { assignMembershipSchema } from '@/schemas/membership';

/**
 * GET /api/memberships — Lists memberships for the active gym with derived date-based statuses.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeApiTenant({ requiredPermission: 'members:view' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const statusFilter = request.nextUrl.searchParams.get('status');
  const memberIdFilter = request.nextUrl.searchParams.get('memberId');
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from('memberships')
    .select('*, members (id, full_name, member_code, phone)')
    .eq('gym_id', auth.context.activeGym.id)
    .order('created_at', { ascending: false });

  if (memberIdFilter) {
    query = query.eq('member_id', memberIdFilter);
  }

  const { data, error } = await query;

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  const today = getTodayInTimezone({
    timezone: auth.context.activeGym.timezone,
  });

  const enriched = (data ?? [])
    .map((ms) => ({
      ...ms,
      effective_status: deriveMembershipStatus({
        storedStatus: ms.status,
        endDate: ms.end_date,
        today,
      }),
    }))
    .filter((ms) =>
      statusFilter && statusFilter !== 'all'
        ? ms.effective_status === statusFilter
        : true,
    );

  return NextResponse.json({ memberships: enriched });
}

/**
 * POST /api/memberships — Assigns a preset plan or custom-duration membership to a member.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'memberships:create',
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

  const parsed = assignMembershipSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid membership payload.',
      status: 400,
    });
  }

  const supabase = await createSupabaseServerClient();
  const { data: member } = await supabase
    .from('members')
    .select('id')
    .eq('id', parsed.data.memberId)
    .eq('gym_id', auth.context.activeGym.id)
    .maybeSingle();

  if (!member) {
    return jsonError({ message: 'Member not found in this gym.', status: 404 });
  }

  let planId: string | null = null;
  let planNameSnapshot = parsed.data.customPlanName?.trim() || 'Custom Membership';
  let priceSnapshot = parsed.data.customPrice ?? 0;
  let currencySnapshot = auth.context.activeGym.currency;
  let durationSnapshot = parsed.data.customDuration ?? 1;
  let durationUnitSnapshot = parsed.data.customDurationUnit ?? 'months';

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
  } else if (
    parsed.data.customDuration === undefined ||
    parsed.data.customDurationUnit === undefined ||
    parsed.data.customPrice === undefined
  ) {
    return jsonError({
      message:
        'Select a membership plan or provide custom duration, unit, and price.',
      status: 400,
    });
  }

  const today = getTodayInTimezone({
    timezone: auth.context.activeGym.timezone,
  });

  const { data: existing } = await supabase
    .from('memberships')
    .select('id, status, end_date')
    .eq('gym_id', auth.context.activeGym.id)
    .eq('member_id', member.id);

  const hasOverlap = (existing ?? []).some((ms) => {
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
        'Member already has an active membership covering this start date. Use Renew instead.',
      status: 409,
    });
  }

  const endDate = calculateEndDate({
    startDate: parsed.data.startDate,
    duration: durationSnapshot,
    durationUnit: durationUnitSnapshot,
  });

  const initialStatus =
    parsed.data.activationMode === 'offline_paid'
      ? deriveMembershipStatus({ storedStatus: 'active', endDate, today })
      : 'pending_payment';

  const { data: membership, error } = await supabase
    .from('memberships')
    .insert({
      gym_id: auth.context.activeGym.id,
      member_id: member.id,
      plan_id: planId,
      plan_name_snapshot: planNameSnapshot,
      price_snapshot: priceSnapshot,
      currency_snapshot: currencySnapshot,
      duration_snapshot: durationSnapshot,
      duration_unit_snapshot: durationUnitSnapshot,
      start_date: parsed.data.startDate,
      end_date: endDate,
      status: initialStatus,
      activation_mode: parsed.data.activationMode,
      created_by: auth.context.user.id,
    })
    .select('*')
    .single();

  if (error || !membership) {
    return jsonError({
      message: error?.message ?? 'Failed to assign membership.',
      status: 500,
    });
  }

  await syncMemberStatus({
    supabase,
    gymId: auth.context.activeGym.id,
    memberId: member.id,
    today,
  });

  await recordAuditLog({
    gymId: auth.context.activeGym.id,
    userId: auth.context.user.id,
    action: 'membership.created',
    entityType: 'member',
    entityId: member.id,
    metadata: {
      membership_id: membership.id,
      plan_name: planNameSnapshot,
      price: priceSnapshot,
      status: initialStatus,
    },
  });

  await dispatchAutomationEvent({
    gymId: auth.context.activeGym.id,
    eventType: 'membership.created',
    data: {
      membership_id: membership.id,
      member_id: member.id,
      plan_name: planNameSnapshot,
      price: priceSnapshot,
      start_date: membership.start_date,
      end_date: membership.end_date,
      status: initialStatus,
    },
  });

  return NextResponse.json({ membership }, { status: 201 });
}
