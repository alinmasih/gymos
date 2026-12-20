import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import { dispatchAutomationEvent } from '@/lib/integrations/n8n';
import {
  buildMemberWritePayload,
  memberFormSchema,
  memberListQuerySchema,
} from '@/schemas/member';

/**
 * GET /api/members — Lists, searches, filters, sorts, and paginates members for the active gym.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeApiTenant({ requiredPermission: 'members:view' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsedQuery = memberListQuerySchema.safeParse(rawParams);

  if (!parsedQuery.success) {
    return jsonError({
      message: 'Invalid query parameters.',
      status: 400,
      details: parsedQuery.error.flatten(),
    });
  }

  const { search, status, dateFrom, dateTo, sortBy, sortOrder, page, pageSize } =
    parsedQuery.data;

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('members')
    .select('*', { count: 'exact' })
    .eq('gym_id', auth.context.activeGym.id);

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }

  if (dateFrom) {
    query = query.gte('joining_date', dateFrom);
  }

  if (dateTo) {
    query = query.lte('joining_date', dateTo);
  }

  if (search && search.length > 0) {
    const escaped = search.replace(/[%_,]/g, '');
    if (escaped) {
      query = query.or(
        `full_name.ilike.%${escaped}%,phone.ilike.%${escaped}%,email.ilike.%${escaped}%,member_code.ilike.%${escaped}%`,
      );
    }
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, count, error } = await query
    .order(sortBy, { ascending: sortOrder === 'asc' })
    .range(from, to);

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  return NextResponse.json({
    members: data ?? [],
    pagination: {
      page,
      pageSize,
      total: count ?? 0,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / pageSize)),
    },
  });
}

/**
 * POST /api/members — Creates a new gym member scoped to the active gym.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'members:create',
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

  const parsed = memberFormSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid member payload.',
      status: 400,
      details: parsed.error.flatten(),
    });
  }

  const payload = buildMemberWritePayload({ input: parsed.data });
  const supabase = await createSupabaseServerClient();

  const { data: created, error } = await supabase
    .from('members')
    .insert({
      ...payload,
      gym_id: auth.context.activeGym.id,
      status: 'inactive',
      created_by: auth.context.user.id,
    })
    .select('*')
    .single();

  if (error || !created) {
    return jsonError({
      message: error?.message ?? 'Failed to create member.',
      status: 500,
    });
  }

  await recordAuditLog({
    gymId: auth.context.activeGym.id,
    userId: auth.context.user.id,
    action: 'member.created',
    entityType: 'member',
    entityId: created.id,
    metadata: {
      member_code: created.member_code,
      full_name: created.full_name,
    },
  });

  await dispatchAutomationEvent({
    gymId: auth.context.activeGym.id,
    eventType: 'member.created',
    data: {
      member_id: created.id,
      member_code: created.member_code,
      full_name: created.full_name,
      phone: created.phone,
      email: created.email,
    },
  });

  return NextResponse.json({ member: created }, { status: 201 });
}
