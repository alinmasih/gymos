import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { generateReceiptPdf } from '@/lib/payments/pdf-receipt';
import type { ReceiptSnapshot } from '@/models/payment';

const uuidSchema = z.string().uuid();

/**
 * GET /api/receipts/:id/pdf — Downloads an immutable receipt as a PDF document.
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

  const snapshot = receipt.snapshot_data as unknown as ReceiptSnapshot;
  const pdfBytes = await generateReceiptPdf({
    receiptNumber: receipt.receipt_number,
    issuedAt: receipt.issued_at,
    snapshot,
  });

  const safeFilename = receipt.receipt_number.replace(/[^a-zA-Z0-9._-]/g, '_');

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${safeFilename}.pdf"`,
    },
  });
}
