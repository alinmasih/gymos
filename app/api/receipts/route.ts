import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';

/**
 * GET /api/receipts — Lists issued receipts for the active gym.
 */
export async function GET() {
  const auth = await authorizeApiTenant({ requiredPermission: 'members:view' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('receipts')
    .select('*, members (id, full_name, member_code, phone)')
    .eq('gym_id', auth.context.activeGym.id)
    .order('issued_at', { ascending: false })
    .limit(100);

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  return NextResponse.json({ receipts: data ?? [] });
}
