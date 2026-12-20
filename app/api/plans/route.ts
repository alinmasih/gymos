import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import { membershipPlanSchema } from '@/schemas/membership';

/**
 * GET /api/plans — Lists membership plans for the active gym.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeApiTenant();
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const statusFilter = request.nextUrl.searchParams.get('status');
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('membership_plans')
    .select('*')
    .eq('gym_id', auth.context.activeGym.id)
    .order('created_at', { ascending: false });

  if (statusFilter === 'active' || statusFilter === 'inactive') {
    query = query.eq('status', statusFilter);
  }

  const { data, error } = await query;

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  return NextResponse.json({ plans: data ?? [] });
}

/**
 * POST /api/plans — Creates a new membership plan for the active gym.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeApiTenant({ requiredPermission: 'plans:manage' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = membershipPlanSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid plan payload.',
      status: 400,
    });
  }

  const supabase = await createSupabaseServerClient();
  const { data: plan, error } = await supabase
    .from('membership_plans')
    .insert({
      gym_id: auth.context.activeGym.id,
      name: parsed.data.name,
      description: parsed.data.description?.trim() || null,
      duration: parsed.data.duration,
      duration_unit: parsed.data.durationUnit,
      price: parsed.data.price,
      currency: parsed.data.currency,
      features: parsed.data.features ?? [],
      status: parsed.data.status ?? 'active',
    })
    .select('*')
    .single();

  if (error || !plan) {
    return jsonError({
      message: error?.message ?? 'Unable to create membership plan.',
      status: 500,
    });
  }

  await recordAuditLog({
    gymId: auth.context.activeGym.id,
    userId: auth.context.user.id,
    action: 'plan.created',
    entityType: 'membership_plan',
    entityId: plan.id,
    metadata: {
      name: plan.name,
      price: plan.price,
      duration: plan.duration,
      duration_unit: plan.duration_unit,
    },
  });

  return NextResponse.json({ plan }, { status: 201 });
}
