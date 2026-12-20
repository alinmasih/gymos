import Link from 'next/link';
import { DownloadIcon, ReceiptIcon } from 'lucide-react';
import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/tenant';
import type { ReceiptSnapshot } from '@/models/payment';
import { WorkspaceShell } from '@/components/dashboard/WorkspaceShell';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
import { Card, CardContent } from '@/components/shared/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/shared/ui/table';

export const metadata = genPageMetadata({
  title: 'Receipts',
  description: 'View and download immutable gym payment receipts.',
});

export default async function ReceiptsPage() {
  const tenantContext = await requireTenantContext({
    redirectPath: '/receipts',
  });
  const supabase = await createSupabaseServerClient();

  const { data: receipts } = await supabase
    .from('receipts')
    .select('*')
    .eq('gym_id', tenantContext.activeGym.id)
    .order('issued_at', { ascending: false })
    .limit(100);

  return (
    <WorkspaceShell
      tenantContext={tenantContext}
      activeRoute="receipts"
      pageTitle="Receipts"
    >
      <Card className="border-gray-200 dark:border-gray-800">
        <CardContent className="pt-6">
          {!receipts || receipts.length === 0 ? (
            <div className="py-12 flex flex-col items-center text-center text-gray-500">
              <ReceiptIcon className="w-10 h-10 mb-3 opacity-50" />
              <p className="font-medium text-gray-900 dark:text-gray-100">
                No receipts issued yet
              </p>
              <p className="text-sm mt-1">
                Receipts are generated automatically after verified payment
                success.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Receipt #</TableHead>
                  <TableHead>Member</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Issued Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipts.map((receipt) => {
                  const snapshot =
                    receipt.snapshot_data as unknown as ReceiptSnapshot;

                  return (
                    <TableRow key={receipt.id}>
                      <TableCell className="font-mono text-xs font-medium">
                        <Link
                          href={`/receipts/${receipt.id}`}
                          className="hover:underline text-primary-600 dark:text-primary-400"
                        >
                          {receipt.receipt_number}
                        </Link>
                      </TableCell>
                      <TableCell>{snapshot.member_name}</TableCell>
                      <TableCell>{snapshot.membership_plan}</TableCell>
                      <TableCell>
                        {snapshot.currency}{' '}
                        {Number(snapshot.amount).toLocaleString('en-IN')}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="uppercase text-xs">
                          {snapshot.payment_method.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-gray-500">
                        {new Date(receipt.issued_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button variant="ghost" size="sm" asChild>
                          <Link href={`/receipts/${receipt.id}`}>View</Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                          <a
                            href={`/api/receipts/${receipt.id}/pdf`}
                            download={`${receipt.receipt_number}.pdf`}
                          >
                            <DownloadIcon className="w-3.5 h-3.5 mr-1" />
                            PDF
                          </a>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </WorkspaceShell>
  );
}
