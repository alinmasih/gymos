'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircleIcon,
  CopyIcon,
  CreditCardIcon,
  ExternalLinkIcon,
  Loader2Icon,
  MessageCircleIcon,
  PlusIcon,
  ReceiptIcon,
  RotateCcwIcon,
  WalletIcon,
} from 'lucide-react';
import type { PaymentRow, PaymentTransactionRow } from '@/models/database';
import type { PaymentMethod, PaymentStatus } from '@/models/payment';
import {
  buildPaymentLinkWhatsAppMessage,
  buildWhatsAppClickToChatUrl,
} from '@/lib/whatsapp';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
import { Checkbox } from '@/components/shared/ui/checkbox';
import { Input } from '@/components/shared/ui/input';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';
import { Card, CardContent } from '@/components/shared/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/shared/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/shared/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/shared/ui/table';

export type EnrichedPayment = PaymentRow & {
  members: { id: string; full_name: string; member_code: string; phone: string } | null;
  memberships: { id: string; plan_name_snapshot: string } | null;
  receipts: Array<{ id: string; receipt_number: string }> | { id: string; receipt_number: string } | null;
  payment_transactions?: PaymentTransactionRow[];
};

interface PaymentsClientProps {
  initialPayments: EnrichedPayment[];
  members: Array<{ id: string; full_name: string; member_code: string; phone: string }>;
  pendingMemberships: Array<{
    id: string;
    member_id: string;
    plan_name_snapshot: string;
    price_snapshot: number;
  }>;
  currency: string;
  canInitiate: boolean;
  canRefund: boolean;
}

const STATUS_STYLE: Record<PaymentStatus, string> = {
  successful: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  pending: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  partially_paid: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  failed: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  refunded: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  cancelled: 'bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30',
};

const NO_MEMBERSHIP_VALUE = '__none__';

/**
 * Payment history, Razorpay Payment Link generation, partial payment, refund, and WhatsApp sharing UI.
 */
export function PaymentsClient({
  initialPayments,
  members,
  pendingMemberships,
  currency,
  canInitiate,
  canRefund,
}: PaymentsClientProps) {
  const router = useRouter();
  const [payments, setPayments] = useState<EnrichedPayment[]>(initialPayments);
  const [statusFilter, setStatusFilter] = useState('all');
  const [memberFilter, setMemberFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Create payment state
  const [createOpen, setCreateOpen] = useState(false);
  const [memberId, setMemberId] = useState(members[0]?.id ?? '');
  const [membershipId, setMembershipId] = useState(NO_MEMBERSHIP_VALUE);
  const [amount, setAmount] = useState(1500);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('razorpay_link');
  const [acceptPartial, setAcceptPartial] = useState(false);
  const [notes, setNotes] = useState('');

  // Partial payment state
  const [partialTarget, setPartialTarget] = useState<EnrichedPayment | null>(
    null,
  );
  const [partialAmount, setPartialAmount] = useState(0);
  const [partialMethod, setPartialMethod] = useState<
    'cash' | 'upi' | 'card' | 'bank_transfer'
  >('upi');
  const [partialRef, setPartialRef] = useState('');

  // Refund state
  const [refundTarget, setRefundTarget] = useState<EnrichedPayment | null>(
    null,
  );
  const [refundAmount, setRefundAmount] = useState(0);
  const [refundNotes, setRefundNotes] = useState('');

  const fetchPayments = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter !== 'all') {
      params.set('status', statusFilter);
    }
    if (memberFilter !== 'all') {
      params.set('memberId', memberFilter);
    }
    if (dateFrom) {
      params.set('dateFrom', dateFrom);
    }
    if (dateTo) {
      params.set('dateTo', dateTo);
    }
    if (minAmount) {
      params.set('minAmount', minAmount);
    }
    if (maxAmount) {
      params.set('maxAmount', maxAmount);
    }

    const res = await fetch(`/api/payments?${params.toString()}`);
    if (!res.ok) {
      return;
    }

    const data = (await res.json()) as { payments: EnrichedPayment[] };
    setPayments(data.payments);
  }, [dateFrom, dateTo, maxAmount, memberFilter, minAmount, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchPayments();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchPayments]);

  const memberPendingMemberships = pendingMemberships.filter(
    (ms) => ms.member_id === memberId,
  );

  function handleCreatePayment(event: React.FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      const response = await fetch('/api/payments/create-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId,
          membershipId:
            membershipId === NO_MEMBERSHIP_VALUE ? undefined : membershipId,
          amount,
          paymentMethod,
          acceptPartial,
          notes,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Unable to create payment.');
        return;
      }

      setCreateOpen(false);
      setNotes('');
      await fetchPayments();
      router.refresh();
    });
  }

  function handlePartialPayment(event: React.FormEvent) {
    event.preventDefault();
    if (!partialTarget) {
      return;
    }
    setErrorMessage(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/payments/${partialTarget.id}/partial`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: partialAmount,
            paymentMethod: partialMethod,
            providerReference: partialRef,
          }),
        },
      );
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Unable to record partial payment.');
        return;
      }

      setPartialTarget(null);
      setPartialRef('');
      await fetchPayments();
      router.refresh();
    });
  }

  function handleRefund(event: React.FormEvent) {
    event.preventDefault();
    if (!refundTarget) {
      return;
    }
    setErrorMessage(null);

    startTransition(async () => {
      const response = await fetch(`/api/payments/${refundTarget.id}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: refundAmount,
          notes: refundNotes,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Unable to record refund.');
        return;
      }

      setRefundTarget(null);
      setRefundNotes('');
      await fetchPayments();
      router.refresh();
    });
  }

  async function copyLink(paymentId: string, url: string) {
    await navigator.clipboard.writeText(url);
    setCopiedId(paymentId);
    setTimeout(() => setCopiedId(null), 1800);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-gray-600 dark:text-gray-400">
          {payments.length} payment {payments.length === 1 ? 'record' : 'records'}
        </div>

        {canInitiate ? (
          <Button
            onClick={() => {
              setErrorMessage(null);
              setCreateOpen(true);
            }}
            disabled={members.length === 0}
          >
            <PlusIcon className="w-4 h-4 mr-1.5" />
            New Payment / Link
          </Button>
        ) : null}
      </div>

      {errorMessage ? (
        <Alert variant="destructive">
          <AlertCircleIcon className="h-4 w-4" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="border-slate-200 dark:border-slate-800 overflow-hidden">
        <CardContent className="pt-6 space-y-4">
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-6 min-w-0">
            <div className="col-span-2 sm:col-span-1 min-w-0">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="successful">Successful</SelectItem>
                <SelectItem value="partially_paid">Partially Paid</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="refunded">Refunded</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
            </div>

            <div className="col-span-2 sm:col-span-1 min-w-0">
              <Select value={memberFilter} onValueChange={setMemberFilter}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Member" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All members</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Input
              type="date"
              aria-label="From date"
              className="col-span-2 sm:col-span-1"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
            <Input
              type="date"
              aria-label="To date"
              className="col-span-2 sm:col-span-1"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
            <Input
              type="number"
              placeholder="Min amount"
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
            />
            <Input
              type="number"
              placeholder="Max amount"
              value={maxAmount}
              onChange={(e) => setMaxAmount(e.target.value)}
            />
          </div>

          {payments.length === 0 ? (
            <div className="py-12 flex flex-col items-center text-center text-gray-500">
              <CreditCardIcon className="w-10 h-10 mb-3 opacity-50" />
              <p className="font-medium text-gray-900 dark:text-gray-100">
                No payments found
              </p>
              <p className="text-sm mt-1">
                Create a Razorpay Payment Link or record a desk payment to get
                started.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Amount / Paid</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Membership</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Receipt</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((payment) => {
                  const receiptObj = Array.isArray(payment.receipts)
                    ? (payment.receipts[0] ?? null)
                    : payment.receipts;
                  const remaining = Math.max(
                    0,
                    Number(payment.amount) - Number(payment.paid_amount),
                  );
                  const whatsappUrl =
                    payment.razorpay_payment_link_url && payment.members?.phone
                      ? buildWhatsAppClickToChatUrl({
                          phone: payment.members.phone,
                          message: buildPaymentLinkWhatsAppMessage({
                            memberName: payment.members.full_name,
                            paymentLink: payment.razorpay_payment_link_url,
                            amount: Number(payment.amount),
                            currency: payment.currency,
                          }),
                        })
                      : null;

                  return (
                    <TableRow key={payment.id}>
                      <TableCell className="font-medium">
                        {payment.members ? (
                          <Link
                            href={`/members/${payment.members.id}`}
                            className="hover:underline text-primary-600 dark:text-primary-400"
                          >
                            {payment.members.full_name}
                          </Link>
                        ) : (
                          'Unknown'
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">
                          {payment.currency}{' '}
                          {Number(payment.amount).toLocaleString('en-IN')}
                        </div>
                        {Number(payment.paid_amount) > 0 &&
                        remaining > 0 ? (
                          <div className="text-xs text-gray-500">
                            Paid: {payment.currency}{' '}
                            {Number(payment.paid_amount).toLocaleString(
                              'en-IN',
                            )}{' '}
                            (Bal: {remaining.toLocaleString('en-IN')})
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs uppercase">
                        {payment.payment_method.replace('_', ' ')}
                      </TableCell>
                      <TableCell className="text-sm text-gray-600 dark:text-gray-400">
                        {payment.memberships?.plan_name_snapshot ?? 'Custom'}
                      </TableCell>
                      <TableCell className="text-xs text-gray-500">
                        {new Date(
                          payment.paid_at ?? payment.created_at,
                        ).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={STATUS_STYLE[payment.payment_status]}
                        >
                          {payment.payment_status.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {receiptObj ? (
                          <Link
                            href={`/receipts/${receiptObj.id}`}
                            className="inline-flex items-center gap-1 text-xs font-mono text-primary-600 hover:underline dark:text-primary-400"
                          >
                            <ReceiptIcon className="w-3.5 h-3.5" />
                            {receiptObj.receipt_number}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell className="text-right space-x-1">
                        {payment.razorpay_payment_link_url ? (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                void copyLink(
                                  payment.id,
                                  payment.razorpay_payment_link_url!,
                                )
                              }
                            >
                              <CopyIcon className="w-3.5 h-3.5 mr-1" />
                              {copiedId === payment.id ? 'Copied' : 'Copy'}
                            </Button>
                            <Button variant="ghost" size="sm" asChild>
                              <a
                                href={payment.razorpay_payment_link_url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <ExternalLinkIcon className="w-3.5 h-3.5" />
                              </a>
                            </Button>
                          </>
                        ) : null}

                        {whatsappUrl ? (
                          <Button variant="ghost" size="sm" asChild>
                            <a
                              href={whatsappUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <MessageCircleIcon className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                              WhatsApp
                            </a>
                          </Button>
                        ) : null}

                        {canInitiate &&
                        (payment.payment_status === 'pending' ||
                          payment.payment_status === 'partially_paid') ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setErrorMessage(null);
                              setPartialTarget(payment);
                              setPartialAmount(remaining);
                            }}
                          >
                            <WalletIcon className="w-3.5 h-3.5 mr-1" />
                            Record Payment
                          </Button>
                        ) : null}

                        {canRefund &&
                        (payment.payment_status === 'successful' ||
                          payment.payment_status === 'partially_paid') ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setErrorMessage(null);
                              setRefundTarget(payment);
                              setRefundAmount(Number(payment.paid_amount));
                            }}
                          >
                            <RotateCcwIcon className="w-3.5 h-3.5 mr-1" />
                            Refund
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Payment Link or Record Payment</DialogTitle>
            <DialogDescription>
              Generate a Razorpay Payment Link or record an offline desk
              payment.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePayment} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Member *</label>
              <Select
                value={memberId}
                onValueChange={(val) => {
                  setMemberId(val);
                  setMembershipId(NO_MEMBERSHIP_VALUE);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select member" />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.full_name} ({m.member_code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {memberPendingMemberships.length > 0 ? (
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  Pending Membership (optional)
                </label>
                <Select
                  value={membershipId}
                  onValueChange={(val) => {
                    setMembershipId(val);
                    const found = memberPendingMemberships.find(
                      (ms) => ms.id === val,
                    );
                    if (found) {
                      setAmount(Number(found.price_snapshot));
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_MEMBERSHIP_VALUE}>
                      Custom / No linked membership
                    </SelectItem>
                    {memberPendingMemberships.map((ms) => (
                      <SelectItem key={ms.id} value={ms.id}>
                        {ms.plan_name_snapshot} ({currency}{' '}
                        {Number(ms.price_snapshot).toLocaleString('en-IN')})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  Amount ({currency}) *
                </label>
                <Input
                  type="number"
                  min={1}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Payment method *</label>
                <Select
                  value={paymentMethod}
                  onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="razorpay_link">
                      Razorpay Payment Link
                    </SelectItem>
                    <SelectItem value="upi">UPI (Desk)</SelectItem>
                    <SelectItem value="cash">Cash (Desk)</SelectItem>
                    <SelectItem value="card">Card (Desk)</SelectItem>
                    <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {paymentMethod === 'razorpay_link' ? (
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <Checkbox
                  checked={acceptPartial}
                  onCheckedChange={(checked) =>
                    setAcceptPartial(checked === true)
                  }
                />
                <span>Allow partial payments on Razorpay link</span>
              </label>
            ) : null}

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Notes</label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note or desk reference"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending || !memberId}>
                {isPending ? (
                  <Loader2Icon className="w-4 h-4 animate-spin" />
                ) : paymentMethod === 'razorpay_link' ? (
                  'Generate Razorpay Link'
                ) : (
                  'Record Paid & Issue Receipt'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(partialTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setPartialTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Partial or Balance Payment</DialogTitle>
            <DialogDescription>
              Remaining balance:{' '}
              {partialTarget
                ? `${partialTarget.currency} ${(
                    Number(partialTarget.amount) -
                    Number(partialTarget.paid_amount)
                  ).toFixed(2)}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePartialPayment} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Amount *</label>
                <Input
                  type="number"
                  min={1}
                  step="0.01"
                  value={partialAmount}
                  onChange={(e) => setPartialAmount(Number(e.target.value))}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Method</label>
                <Select
                  value={partialMethod}
                  onValueChange={(v) =>
                    setPartialMethod(
                      v as 'cash' | 'upi' | 'card' | 'bank_transfer',
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="upi">UPI</SelectItem>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="card">Card</SelectItem>
                    <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Reference ID</label>
              <Input
                value={partialRef}
                onChange={(e) => setPartialRef(e.target.value)}
                placeholder="UPI ref / transaction ID"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPartialTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                Save Installment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(refundTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRefundTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Refund</DialogTitle>
            <DialogDescription>
              Creates a separate refund transaction while preserving original
              payment and receipt records.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRefund} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Refund amount *</label>
              <Input
                type="number"
                min={1}
                step="0.01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(Number(e.target.value))}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Reason *</label>
              <Input
                value={refundNotes}
                onChange={(e) => setRefundNotes(e.target.value)}
                placeholder="Member cancellation / duplicate payment"
                required
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRefundTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={isPending}>
                Confirm Refund
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
