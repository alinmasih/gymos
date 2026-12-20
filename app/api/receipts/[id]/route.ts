import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';

const uuidSchema = z.string().uuid();

/**
 * GET /api/receipts/:id — Retrieves a single immutable receipt scoped to the active gym.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiTenant({ requiredPermission: 'members:view' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError({ message: 'Invalid receipt ID.', status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: receipt, error } = await supabase
    .from('receipts')
    .select('*')
    .eq('id', id)
    .eq('gym_id', auth.context.activeGym.id)
    .maybeSingle();

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  if (!receipt) {
    return jsonError({ message: 'Receipt not found.', status: 404 });
  }

  return NextResponse.json({ receipt });
}
