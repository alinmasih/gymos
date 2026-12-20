import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import {
  ArrowLeftIcon,
  DownloadIcon,
  MessageCircleIcon,
} from 'lucide-react';
import { genPageMetadata } from '@/app/seo';
import { getPublicEnv } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import {
  buildReceiptWhatsAppMessage,
  buildWhatsAppClickToChatUrl,
} from '@/lib/whatsapp';
import type { ReceiptSnapshot } from '@/models/payment';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/shared/ui/card';

export const metadata = genPageMetadata({
  title: 'Receipt Details',
  description: 'View, download, or share an immutable payment receipt.',
});

const uuidSchema = z.string().uuid();

export default async function ReceiptDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const tenantContext = await requireTenantContext({
    redirectPath: '/receipts',
  });

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  const { data: receipt } = await supabase
    .from('receipts')
    .select('*')
    .eq('id', id)
    .eq('gym_id', tenantContext.activeGym.id)
    .maybeSingle();

  if (!receipt) {
    notFound();
  }

  const snapshot = receipt.snapshot_data as unknown as ReceiptSnapshot;
  const publicEnv = getPublicEnv();
  const receiptUrl = `${publicEnv.NEXT_PUBLIC_APP_URL}/receipts/${receipt.id}`;
  const whatsappUrl = snapshot.member_phone
    ? buildWhatsAppClickToChatUrl({
        phone: snapshot.member_phone,
        message: buildReceiptWhatsAppMessage({
          memberName: snapshot.member_name,
          gymName: snapshot.gym_name,
          receiptNumber: receipt.receipt_number,
          amount: Number(snapshot.amount),
          currency: snapshot.currency,
          receiptUrl,
        }),
      })
    : null;

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="receipts"
      pageTitle={`Receipt ${receipt.receipt_number}`}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="sm" asChild>
            <Link href="/receipts">
              <ArrowLeftIcon className="w-4 h-4 mr-1.5" />
              Back to Receipts
            </Link>
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            {whatsappUrl ? (
              <Button variant="outline" size="sm" asChild>
                <a href={whatsappUrl} target="_blank" rel="noreferrer">
                  <MessageCircleIcon className="w-4 h-4 mr-1.5 text-emerald-600" />
                  Share via WhatsApp
                </a>
              </Button>
            ) : null}
            <Button size="sm" asChild>
              <a
                href={`/api/receipts/${receipt.id}/pdf`}
                download={`${receipt.receipt_number}.pdf`}
              >
                <DownloadIcon className="w-4 h-4 mr-1.5" />
                Download PDF
              </a>
            </Button>
          </div>
        </div>

        <Card className="max-w-2xl border-gray-200 dark:border-gray-800">
          <CardHeader className="border-b border-gray-100 dark:border-gray-800">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <CardTitle className="text-xl">{snapshot.gym_name}</CardTitle>
                <CardDescription className="mt-1">
                  {snapshot.gym_address}
                  <br />
                  {snapshot.gym_email} · {snapshot.gym_phone}
                </CardDescription>
              </div>
              <div className="text-right">
                <Badge variant="secondary" className="font-mono">
                  {receipt.receipt_number}
                </Badge>
                <div className="text-xs text-gray-500 mt-1">
                  Issued {new Date(receipt.issued_at).toLocaleString()}
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6 space-y-6 text-sm">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="text-xs uppercase text-gray-500 mb-1">
                  Billed To
                </div>
                <div className="font-semibold">{snapshot.member_name}</div>
                <div className="text-gray-600 dark:text-gray-400">
                  {snapshot.member_phone}
                  {snapshot.member_email ? ` · ${snapshot.member_email}` : ''}
                </div>
              </div>
              <div className="sm:text-right">
                <div className="text-xs uppercase text-gray-500 mb-1">
                  Amount Paid
                </div>
                <div className="text-2xl font-bold">
                  {snapshot.currency}{' '}
                  {Number(snapshot.amount).toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-gray-200 dark:border-gray-800 p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-gray-500">Membership Plan</span>
                <span className="font-medium">{snapshot.membership_plan}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Payment Method</span>
                <span className="uppercase">
                  {snapshot.payment_method.replace('_', ' ')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Reference</span>
                <span className="font-mono text-xs">
                  {snapshot.payment_reference}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Status</span>
                <Badge variant="outline" className="uppercase">
                  {snapshot.payment_status}
                </Badge>
              </div>
            </div>

            <p className="text-xs text-gray-500">
              This receipt is immutable. Any refunds or corrections are tracked
              as separate transactions.
            </p>
          </CardContent>
        </Card>
      </div>
    </WorkspaceShell>
  );
}
