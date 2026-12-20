import { NextResponse, type NextRequest } from 'next/server';
import { authorizeApiTenant } from '@/lib/api/tenant-api';
import {
  buildCsvTemplate,
  buildXlsxTemplateBuffer,
} from '@/lib/members/import-parser';

/**
 * GET /api/members/import/template?format=csv|xlsx — Downloads a member import template file.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeApiTenant({ requiredPermission: 'members:view' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const format = request.nextUrl.searchParams.get('format') ?? 'csv';

  if (format === 'xlsx') {
    const buffer = await buildXlsxTemplateBuffer();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition':
          'attachment; filename="gymos-members-template.xlsx"',
      },
    });
  }

  const csv = buildCsvTemplate();
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="gymos-members-template.csv"',
    },
  });
}
