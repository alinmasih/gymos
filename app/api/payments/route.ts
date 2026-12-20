import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';

/**
 * GET /api/payments — Lists payments for the active gym with optional filtering.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'payments:initiate',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const params = request.nextUrl.searchParams;
  const status = params.get('status');
  const memberId = params.get('memberId');
  const dateFrom = params.get('dateFrom');
  const dateTo = params.get('dateTo');
  const minAmount = params.get('minAmount');
  const maxAmount = params.get('maxAmount');

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('payments')
    .select(
      '*, members (id, full_name, member_code, phone), memberships (id, plan_name_snapshot), receipts (id, receipt_number), payment_transactions (*)',
    )
    .eq('gym_id', auth.context.activeGym.id)
    .order('created_at', { ascending: false })
    .limit(100);

  if (
    status &&
    status !== 'all' &&
    ['pending', 'successful', 'failed', 'partially_paid', 'refunded', 'cancelled'].includes(
      status,
    )
  ) {
    query = query.eq(
      'payment_status',
      status as
        | 'pending'
        | 'successful'
        | 'failed'
        | 'partially_paid'
        | 'refunded'
        | 'cancelled',
    );
  }

  if (memberId && memberId !== 'all') {
    query = query.eq('member_id', memberId);
  }

  if (dateFrom) {
    query = query.gte('created_at', `${dateFrom}T00:00:00.000Z`);
  }

  if (dateTo) {
    query = query.lte('created_at', `${dateTo}T23:59:59.999Z`);
  }

  if (minAmount && !Number.isNaN(Number(minAmount))) {
    query = query.gte('amount', Number(minAmount));
  }

  if (maxAmount && !Number.isNaN(Number(maxAmount))) {
    query = query.lte('amount', Number(maxAmount));
  }

  const { data, error } = await query;

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  return NextResponse.json({ payments: data ?? [] });
}
