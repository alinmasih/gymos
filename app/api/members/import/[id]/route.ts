import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';

const uuidSchema = z.string().uuid();

/**
 * GET /api/members/import/:id — Returns import job summary and row-level error details.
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
    return jsonError({ message: 'Invalid import job ID.', status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const [{ data: job, error: jobErr }, { data: errors }] = await Promise.all([
    supabase
      .from('member_import_jobs')
      .select('*')
      .eq('id', id)
      .eq('gym_id', auth.context.activeGym.id)
      .maybeSingle(),
    supabase
      .from('member_import_errors')
      .select('*')
      .eq('import_job_id', id)
      .eq('gym_id', auth.context.activeGym.id)
      .order('row_number', { ascending: true })
      .limit(100),
  ]);

  if (jobErr) {
    return jsonError({ message: jobErr.message, status: 500 });
  }

  if (!job) {
    return jsonError({ message: 'Import job not found.', status: 404 });
  }

  return NextResponse.json({
    job,
    errors: errors ?? [],
  });
}
