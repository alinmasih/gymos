import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { checkRateLimit, rateLimitResponse } from '@/lib/security/rate-limit';
import {
  autoMapColumns,
  evaluateImportRows,
  parseSpreadsheetBuffer,
} from '@/lib/members/import-parser';
import type { ColumnMapping } from '@/models/member';

/**
 * POST /api/members/import/preview — Parses and validates an uploaded CSV/XLSX file without persisting members.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeApiTenant({
    requiredPermission: 'members:create',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const rateLimit = await checkRateLimit({
    key: `members:import:preview:${auth.context.activeGym.id}`,
    limit: 30,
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

  let customMapping: ColumnMapping | null = null;
  const rawMapping = formData.get('mapping');
  if (typeof rawMapping === 'string' && rawMapping.trim()) {
    try {
      customMapping = JSON.parse(rawMapping) as ColumnMapping;
    } catch {
      return jsonError({ message: 'Invalid column mapping JSON.', status: 400 });
    }
  }

  try {
    const buffer = await file.arrayBuffer();
    const parsed = await parseSpreadsheetBuffer({
      buffer,
      filename: file.name,
    });

    const mapping = customMapping ?? autoMapColumns({ headers: parsed.headers });
    const supabase = await createSupabaseServerClient();

    const { data: existingMembers, error } = await supabase
      .from('members')
      .select('phone_normalized, email')
      .eq('gym_id', auth.context.activeGym.id);

    if (error) {
      return jsonError({ message: error.message, status: 500 });
    }

    const preview = evaluateImportRows({
      filename: file.name,
      headers: parsed.headers,
      parsedRows: parsed.rows,
      mapping,
      existingMembers: existingMembers ?? [],
    });

    return NextResponse.json({ preview });
  } catch (error) {
    return jsonError({
      message:
        error instanceof Error ? error.message : 'Failed to parse upload file.',
      status: 400,
    });
  }
}
