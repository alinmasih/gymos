import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import { checkRateLimit, rateLimitResponse } from '@/lib/security/rate-limit';
import {
  autoMapColumns,
  evaluateImportRows,
  parseSpreadsheetBuffer,
} from '@/lib/members/import-parser';
import type { Json, MemberInsert } from '@/models/database';
import type { ColumnMapping } from '@/models/member';

const INSERT_BATCH_SIZE = 200;

/**
 * GET /api/members/import — Lists recent member import jobs for the active gym.
 */
export async function GET() {
  const auth = await authorizeApiTenant({ requiredPermission: 'members:view' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('member_import_jobs')
    .select('*')
    .eq('gym_id', auth.context.activeGym.id)
    .order('created_at', { ascending: false })
    .limit(25);

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  return NextResponse.json({ jobs: data ?? [] });
}

/**
 * POST /api/members/import — Confirms and executes a member spreadsheet import for the active gym.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'members:create',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const rateLimit = await checkRateLimit({
    key: `members:import:${auth.context.activeGym.id}`,
    limit: 15,
    windowSeconds: 60,
  });
  if (!rateLimit.allowed) {
    return rateLimitResponse({ result: rateLimit });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError({ message: 'Invalid multipart form data.', status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return jsonError({ message: 'Please attach a .xlsx or .csv file.', status: 400 });
  }

  const rawIdempotencyKey = formData.get('idempotencyKey');
  const idempotencyKey =
    typeof rawIdempotencyKey === 'string' && rawIdempotencyKey.trim()
      ? rawIdempotencyKey.trim()
      : null;

  const supabase = await createSupabaseServerClient();

  if (idempotencyKey) {
    const { data: existingJob } = await supabase
      .from('member_import_jobs')
      .select('*')
      .eq('gym_id', auth.context.activeGym.id)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existingJob) {
      return NextResponse.json({ job: existingJob, deduplicated: true });
    }
  }

  let customMapping: ColumnMapping | null = null;
  const rawMapping = formData.get('mapping');
  if (typeof rawMapping === 'string' && rawMapping.trim()) {
    try {
      customMapping = JSON.parse(rawMapping) as ColumnMapping;
    } catch {
      return jsonError({ message: 'Invalid column mapping JSON.', status: 400 });
    }
  }

  const includeDuplicateRows = new Set<number>();
  const rawDuplicateRows = formData.get('importDuplicateRowNumbers');
  if (typeof rawDuplicateRows === 'string' && rawDuplicateRows.trim()) {
    try {
      const parsedNums = JSON.parse(rawDuplicateRows) as unknown;
      if (Array.isArray(parsedNums)) {
        for (const num of parsedNums) {
          if (typeof num === 'number' && Number.isInteger(num)) {
            includeDuplicateRows.add(num);
          }
        }
      }
    } catch {
      return jsonError({
        message: 'Invalid duplicate row selection JSON.',
        status: 400,
      });
    }
  }

  let parsedFile;
  try {
    const buffer = await file.arrayBuffer();
    parsedFile = await parseSpreadsheetBuffer({ buffer, filename: file.name });
  } catch (error) {
    return jsonError({
      message:
        error instanceof Error ? error.message : 'Unable to read upload file.',
      status: 400,
    });
  }

  const mapping =
    customMapping ?? autoMapColumns({ headers: parsedFile.headers });

  const { data: existingMembers, error: existingErr } = await supabase
    .from('members')
    .select('phone_normalized, email')
    .eq('gym_id', auth.context.activeGym.id);

  if (existingErr) {
    return jsonError({ message: existingErr.message, status: 500 });
  }

  const summary = evaluateImportRows({
    filename: file.name,
    headers: parsedFile.headers,
    parsedRows: parsedFile.rows,
    mapping,
    existingMembers: existingMembers ?? [],
  });

  const { data: job, error: jobErr } = await supabase
    .from('member_import_jobs')
    .insert({
      gym_id: auth.context.activeGym.id,
      created_by: auth.context.user.id,
      original_filename: file.name,
      status: 'processing',
      total_rows: summary.totalRows,
      idempotency_key: idempotencyKey,
    })
    .select('*')
    .single();

  if (jobErr || !job) {
    return jsonError({
      message: jobErr?.message ?? 'Failed to create import job.',
      status: 500,
    });
  }

  const rowsToInsert: Array<{ rowNumber: number; raw: Record<string, string>; payload: MemberInsert }> = [];
  const errorRecords: Array<{
    gym_id: string;
    import_job_id: string;
    row_number: number;
    original_data: Json;
    error_reason: string;
  }> = [];

  let skippedDuplicates = 0;

  for (const row of summary.rows) {
    if (row.status === 'invalid') {
      errorRecords.push({
        gym_id: auth.context.activeGym.id,
        import_job_id: job.id,
        row_number: row.rowNumber,
        original_data: row.raw as Json,
        error_reason: row.reasons.join('; '),
      });
      continue;
    }

    if (
      row.status === 'duplicate' &&
      !includeDuplicateRows.has(row.rowNumber)
    ) {
      skippedDuplicates += 1;
      continue;
    }

    if (!row.normalized) {
      continue;
    }

    rowsToInsert.push({
      rowNumber: row.rowNumber,
      raw: row.raw,
      payload: {
        gym_id: auth.context.activeGym.id,
        full_name: row.normalized.fullName,
        phone: row.normalized.phone,
        phone_normalized: row.normalized.phoneNormalized,
        email: row.normalized.email,
        date_of_birth: row.normalized.dateOfBirth,
        gender: row.normalized.gender,
        address: row.normalized.address,
        joining_date: row.normalized.joiningDate,
        status: 'inactive',
        created_by: auth.context.user.id,
      },
    });
  }

  let importedCount = 0;

  for (let start = 0; start < rowsToInsert.length; start += INSERT_BATCH_SIZE) {
    const batch = rowsToInsert.slice(start, start + INSERT_BATCH_SIZE);
    const { error: batchErr } = await supabase
      .from('members')
      .insert(batch.map((item) => item.payload));

    if (!batchErr) {
      importedCount += batch.length;
      continue;
    }

    // Fall back to row-by-row inserts so valid rows aren't lost on a single constraint error
    for (const item of batch) {
      const { error: rowErr } = await supabase
        .from('members')
        .insert(item.payload);
      if (rowErr) {
        errorRecords.push({
          gym_id: auth.context.activeGym.id,
          import_job_id: job.id,
          row_number: item.rowNumber,
          original_data: item.raw as Json,
          error_reason: rowErr.message,
        });
      } else {
        importedCount += 1;
      }
    }
  }

  if (errorRecords.length > 0) {
    await supabase.from('member_import_errors').insert(errorRecords);
  }

  const { data: completedJob, error: finishErr } = await supabase
    .from('member_import_jobs')
    .update({
      status: 'completed',
      imported_rows: importedCount,
      duplicate_rows: skippedDuplicates,
      failed_rows: errorRecords.length,
      completed_at: new Date().toISOString(),
    })
    .eq('id', job.id)
    .eq('gym_id', auth.context.activeGym.id)
    .select('*')
    .single();

  if (finishErr || !completedJob) {
    return jsonError({
      message: finishErr?.message ?? 'Failed to finalize import job.',
      status: 500,
    });
  }

  await recordAuditLog({
    gymId: auth.context.activeGym.id,
    userId: auth.context.user.id,
    action: 'member.imported',
    entityType: 'member_import_job',
    entityId: completedJob.id,
    metadata: {
      filename: file.name,
      total_rows: completedJob.total_rows,
      imported_rows: completedJob.imported_rows,
      duplicate_rows: completedJob.duplicate_rows,
      failed_rows: completedJob.failed_rows,
    },
  });

  return NextResponse.json(
    {
      job: completedJob,
      deduplicated: false,
    },
    { status: 201 },
  );
}
