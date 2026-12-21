import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { hasPermission } from '@/lib/auth/permissions';
import { recordAuditLog } from '@/lib/audit';
import { dispatchAutomationEvent } from '@/lib/integrations/n8n';
import {
  calculateEndDate,
  deriveTrialStatus,
  getTodayInTimezone,
  syncMemberStatus,
} from '@/lib/memberships/lifecycle';
import { buildMemberWritePayload, memberFormSchema } from '@/schemas/member';
import { createTrialSchema } from '@/schemas/membership';

/**
 * GET /api/trials — Lists trials for the active gym with derived date-based statuses.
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
    .from('trials')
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
    .map((trial) => ({
      ...trial,
      effective_status: deriveTrialStatus({
        storedStatus: trial.status,
        startDate: trial.start_date,
        endDate: trial.end_date,
        today,
      }),
    }))
    .filter((trial) =>
      statusFilter && statusFilter !== 'all'
        ? trial.effective_status === statusFilter
        : true,
    );

  return NextResponse.json({ trials: enriched });
}

/**
 * POST /api/trials — Creates a free trial for a member in the active gym.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'trials:manage',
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

  const parsed = createTrialSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid trial payload.',
      status: 400,
    });
  }

  const supabase = await createSupabaseServerClient();
  let member: {
    id: string;
    full_name: string;
    phone: string;
    email: string | null;
  } | null = null;

  if (parsed.data.newMember) {
    const canCreateMember = hasPermission({
      role: auth.context.activeGym.role,
      permission: 'members:create',
      customPermissions: auth.context.activeGym.customPermissions,
    });
    if (!canCreateMember) {
      return jsonError({
        message: 'Insufficient permissions: requires members:create.',
        status: 403,
      });
    }

    const memberParsed = memberFormSchema.safeParse(parsed.data.newMember);
    if (!memberParsed.success) {
      return jsonError({
        message:
          memberParsed.error.issues[0]?.message ?? 'Invalid new member details.',
        status: 400,
      });
    }

    const memberPayload = buildMemberWritePayload({ input: memberParsed.data });

    if (memberPayload.phone_normalized) {
      const { data: dup } = await supabase
        .from('members')
        .select('id')
        .eq('gym_id', auth.context.activeGym.id)
        .eq('phone_normalized', memberPayload.phone_normalized)
        .maybeSingle();

      if (dup) {
        return jsonError({
          message:
            'A member with this phone number already exists. Please select them from Existing Member.',
          status: 409,
        });
      }
    }

    const { data: createdMember, error: createMemberErr } = await supabase
      .from('members')
      .insert({
        ...memberPayload,
        gym_id: auth.context.activeGym.id,
        status: 'inactive',
        created_by: auth.context.user.id,
      })
      .select('id, full_name, phone, email')
      .single();

    if (createMemberErr || !createdMember) {
      return jsonError({
        message: createMemberErr?.message ?? 'Unable to create member.',
        status: 500,
      });
    }

    member = createdMember;

    await recordAuditLog({
      gymId: auth.context.activeGym.id,
      userId: auth.context.user.id,
      action: 'member.created',
      entityType: 'member',
      entityId: createdMember.id,
      metadata: {
        full_name: createdMember.full_name,
        source: 'trial_onboarding',
      },
    });

    await dispatchAutomationEvent({
      gymId: auth.context.activeGym.id,
      eventType: 'member.created',
      data: {
        member_id: createdMember.id,
        full_name: createdMember.full_name,
        phone: createdMember.phone,
        email: createdMember.email,
      },
    });
  } else if (parsed.data.memberId) {
    const { data: existingMember } = await supabase
      .from('members')
      .select('id, full_name, phone, email')
      .eq('id', parsed.data.memberId)
      .eq('gym_id', auth.context.activeGym.id)
      .maybeSingle();
    member = existingMember;
  }

  if (!member) {
    return jsonError({ message: 'Member not found in this gym.', status: 404 });
  }

  const today = getTodayInTimezone({
    timezone: auth.context.activeGym.timezone,
  });

  const { data: existingTrials } = await supabase
    .from('trials')
    .select('id, status, start_date, end_date')
    .eq('gym_id', auth.context.activeGym.id)
    .eq('member_id', member.id);

  const hasOpenTrial = (existingTrials ?? []).some((tr) => {
    const derived = deriveTrialStatus({
      storedStatus: tr.status,
      startDate: tr.start_date,
      endDate: tr.end_date,
      today,
    });
    return derived === 'active' || derived === 'upcoming';
  });

  if (hasOpenTrial) {
    return jsonError({
      message: 'Member already has an active or upcoming trial.',
      status: 409,
    });
  }

  const endDate = calculateEndDate({
    startDate: parsed.data.startDate,
    duration: parsed.data.durationDays,
    durationUnit: 'days',
  });

  const initialStatus = deriveTrialStatus({
    storedStatus: 'active',
    startDate: parsed.data.startDate,
    endDate,
    today,
  });

  const { data: trial, error } = await supabase
    .from('trials')
    .insert({
      gym_id: auth.context.activeGym.id,
      member_id: member.id,
      start_date: parsed.data.startDate,
      end_date: endDate,
      status: initialStatus,
      notes: parsed.data.notes?.trim() || null,
      created_by: auth.context.user.id,
    })
    .select('*')
    .single();

  if (error || !trial) {
    return jsonError({
      message: error?.message ?? 'Unable to create trial.',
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
    action: 'trial.created',
    entityType: 'member',
    entityId: member.id,
    metadata: {
      trial_id: trial.id,
      start_date: trial.start_date,
      end_date: trial.end_date,
    },
  });

  await dispatchAutomationEvent({
    gymId: auth.context.activeGym.id,
    eventType: 'trial.created',
    data: {
      trial_id: trial.id,
      member_id: member.id,
      member_name: member.full_name,
      member_phone: member.phone,
      member_email: member.email,
      gym_name: auth.context.activeGym.name,
      start_date: trial.start_date,
      end_date: trial.end_date,
    },
  });

  return NextResponse.json({ trial }, { status: 201 });
}
