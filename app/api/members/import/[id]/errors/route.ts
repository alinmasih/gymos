import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { buildImportErrorsCsv } from '@/lib/members/import-parser';

const uuidSchema = z.string().uuid();

/**
 * GET /api/members/import/:id/errors — Downloads failed import rows and failure reasons as CSV.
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
  const { data: job } = await supabase
    .from('member_import_jobs')
    .select('id, original_filename')
    .eq('id', id)
    .eq('gym_id', auth.context.activeGym.id)
    .maybeSingle();

  if (!job) {
    return jsonError({ message: 'Import job not found.', status: 404 });
  }

  const { data: errors, error } = await supabase
    .from('member_import_errors')
    .select('row_number, error_reason, original_data')
    .eq('import_job_id', id)
    .eq('gym_id', auth.context.activeGym.id)
    .order('row_number', { ascending: true });

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  const csv = buildImportErrorsCsv({ errors: errors ?? [] });
  const safeBaseName = job.original_filename.replace(/[^a-zA-Z0-9._-]/g, '_');

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="errors-${safeBaseName}.csv"`,
    },
  });
}
