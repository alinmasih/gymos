'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  Loader2Icon,
  PlusIcon,
  RefreshCwIcon,
  UserCheckIcon,
  XCircleIcon,
} from 'lucide-react';
import type { MembershipPlanRow, MembershipRow } from '@/models/database';
import type { DurationUnit, MembershipStatus } from '@/models/membership';
import {
  calculateEndDate,
  computeRenewalStartDate,
} from '@/lib/memberships/lifecycle';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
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

export type EnrichedMembership = MembershipRow & {
  effective_status: MembershipStatus;
  members: { id: string; full_name: string; member_code: string; phone: string } | null;
};

interface MembershipsClientProps {
  memberships: EnrichedMembership[];
  members: Array<{ id: string; full_name: string; member_code: string }>;
  activePlans: MembershipPlanRow[];
  today: string;
  currency: string;
  canManage: boolean;
}

const STATUS_BADGE: Record<MembershipStatus, string> = {
  active: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  pending_payment: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  expired: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  cancelled: 'bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30',
};

const CUSTOM_PLAN_VALUE = '__custom__';

/**
 * Memberships listing, assignment, renewal, and pending-activation management UI.
 */
export function MembershipsClient({
  memberships,
  members,
  activePlans,
  today,
  currency,
  canManage,
}: MembershipsClientProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [assignOpen, setAssignOpen] = useState(false);
  const [renewTarget, setRenewTarget] = useState<EnrichedMembership | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Assign form state
  const [memberId, setMemberId] = useState(members[0]?.id ?? '');
  const [planChoice, setPlanChoice] = useState<string>(
    activePlans[0]?.id ?? CUSTOM_PLAN_VALUE,
  );
  const [customName, setCustomName] = useState('Custom Membership');
  const [customDuration, setCustomDuration] = useState(1);
  const [customUnit, setCustomUnit] = useState<DurationUnit>('months');
  const [customPrice, setCustomPrice] = useState(1500);
  const [startDate, setStartDate] = useState(today);
  const [activationMode, setActivationMode] = useState<
    'offline_paid' | 'online_pending'
  >('offline_paid');

  // Renew form state
  const [renewPlanChoice, setRenewPlanChoice] = useState<string>(
    activePlans[0]?.id ?? CUSTOM_PLAN_VALUE,
  );
  const [renewStartDate, setRenewStartDate] = useState(today);
  const [renewCustomDuration, setRenewCustomDuration] = useState(1);
  const [renewCustomUnit, setRenewCustomUnit] = useState<DurationUnit>('months');
  const [renewCustomPrice, setRenewCustomPrice] = useState(1500);
  const [renewActivationMode, setRenewActivationMode] = useState<
    'offline_paid' | 'online_pending'
  >('offline_paid');

  const selectedPlan = activePlans.find((p) => p.id === planChoice) ?? null;
  const computedEndDate =
    startDate &&
    calculateEndDate({
      startDate,
      duration: selectedPlan ? selectedPlan.duration : customDuration,
      durationUnit: selectedPlan ? selectedPlan.duration_unit : customUnit,
    });

  const filtered = memberships.filter((ms) =>
    statusFilter === 'all' ? true : ms.effective_status === statusFilter,
  );

  function handleAssign(event: React.FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    const payload =
      planChoice !== CUSTOM_PLAN_VALUE
        ? {
            memberId,
            planId: planChoice,
            startDate,
            activationMode,
          }
        : {
            memberId,
            customPlanName: customName,
            customDuration,
            customDurationUnit: customUnit,
            customPrice,
            startDate,
            activationMode,
          };

    startTransition(async () => {
      const response = await fetch('/api/memberships', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Unable to assign membership.');
        return;
      }

      setAssignOpen(false);
      router.refresh();
    });
  }

  function handleRenew(event: React.FormEvent) {
    event.preventDefault();
    if (!renewTarget) {
      return;
    }
    setErrorMessage(null);

    const payload =
      renewPlanChoice !== CUSTOM_PLAN_VALUE
        ? {
            planId: renewPlanChoice,
            startDate: renewStartDate,
            activationMode: renewActivationMode,
          }
        : {
            customDuration: renewCustomDuration,
            customDurationUnit: renewCustomUnit,
            customPrice: renewCustomPrice,
            startDate: renewStartDate,
            activationMode: renewActivationMode,
          };

    startTransition(async () => {
      const response = await fetch(`/api/memberships/${renewTarget.id}/renew`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Unable to renew membership.');
        return;
      }

      setRenewTarget(null);
      router.refresh();
    });
  }

  function handleMembershipAction(
    membershipId: string,
    action: 'activate' | 'cancel',
  ) {
    setErrorMessage(null);

    startTransition(async () => {
      const response = await fetch(`/api/memberships/${membershipId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Unable to update membership.');
        return;
      }

      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-52">
            <SelectValue placeholder="Filter status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All memberships</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="pending_payment">Pending Payment</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>

        {canManage ? (
          <Button
            onClick={() => {
              setErrorMessage(null);
              setAssignOpen(true);
            }}
            disabled={members.length === 0}
          >
            <PlusIcon className="w-4 h-4 mr-1.5" />
            Assign Membership
          </Button>
        ) : null}
      </div>

      {errorMessage ? (
        <Alert variant="destructive">
          <AlertCircleIcon className="h-4 w-4" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="border-gray-200 dark:border-gray-800">
        <CardContent className="pt-6">
          {filtered.length === 0 ? (
            <div className="py-12 flex flex-col items-center text-center text-gray-500">
              <UserCheckIcon className="w-10 h-10 mb-3 opacity-50" />
              <p className="font-medium text-gray-900 dark:text-gray-100">
                No memberships found
              </p>
              <p className="text-sm mt-1">
                Assign a plan to a member to track active and expiring
                memberships.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Plan Snapshot</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((ms) => (
                  <TableRow key={ms.id}>
                    <TableCell className="font-medium">
                      {ms.members ? (
                        <Link
                          href={`/members/${ms.members.id}`}
                          className="hover:underline text-primary-600 dark:text-primary-400"
                        >
                          {ms.members.full_name}
                        </Link>
                      ) : (
                        'Unknown member'
                      )}
                    </TableCell>
                    <TableCell>
                      <div>{ms.plan_name_snapshot}</div>
                      <div className="text-xs text-gray-500">
                        {ms.duration_snapshot} {ms.duration_unit_snapshot}
                      </div>
                    </TableCell>
                    <TableCell>
                      {ms.currency_snapshot}{' '}
                      {Number(ms.price_snapshot).toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="text-sm">
                      {ms.start_date} → {ms.end_date}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={STATUS_BADGE[ms.effective_status]}
                      >
                        {ms.effective_status.replace('_', ' ')}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      {canManage && ms.effective_status === 'pending_payment' ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            handleMembershipAction(ms.id, 'activate')
                          }
                        >
                          <CheckCircle2Icon className="w-3.5 h-3.5 mr-1" />
                          Mark Paid
                        </Button>
                      ) : null}

                      {canManage && ms.effective_status !== 'cancelled' ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isPending}
                          onClick={() => {
                            setErrorMessage(null);
                            setRenewTarget(ms);
                            setRenewPlanChoice(
                              ms.plan_id &&
                                activePlans.some((p) => p.id === ms.plan_id)
                                ? ms.plan_id
                                : CUSTOM_PLAN_VALUE,
                            );
                            setRenewStartDate(
                              computeRenewalStartDate({
                                currentEndDate: ms.end_date,
                                today,
                              }),
                            );
                            setRenewCustomDuration(ms.duration_snapshot);
                            setRenewCustomUnit(ms.duration_unit_snapshot);
                            setRenewCustomPrice(Number(ms.price_snapshot));
                          }}
                        >
                          <RefreshCwIcon className="w-3.5 h-3.5 mr-1" />
                          Renew
                        </Button>
                      ) : null}

                      {canManage && ms.effective_status !== 'cancelled' ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            handleMembershipAction(ms.id, 'cancel')
                          }
                        >
                          <XCircleIcon className="w-3.5 h-3.5 mr-1" />
                          Cancel
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Assign Membership</DialogTitle>
            <DialogDescription>
              Assign an active plan or custom duration to a gym member.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAssign} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Member *</label>
              <Select value={memberId} onValueChange={setMemberId}>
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

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Plan *</label>
              <Select value={planChoice} onValueChange={setPlanChoice}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {activePlans.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.duration} {p.duration_unit} · {p.currency}{' '}
                      {Number(p.price).toLocaleString('en-IN')})
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM_PLAN_VALUE}>
                    Custom duration &amp; price
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {planChoice === CUSTOM_PLAN_VALUE ? (
              <div className="space-y-3 p-3 rounded-lg border border-gray-200 dark:border-gray-800">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Custom label</label>
                  <Input
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    required
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Duration</label>
                    <Input
                      type="number"
                      min={1}
                      value={customDuration}
                      onChange={(e) => setCustomDuration(Number(e.target.value))}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Unit</label>
                    <Select
                      value={customUnit}
                      onValueChange={(v) => setCustomUnit(v as DurationUnit)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="days">Days</SelectItem>
                        <SelectItem value="weeks">Weeks</SelectItem>
                        <SelectItem value="months">Months</SelectItem>
                        <SelectItem value="years">Years</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">
                      Price ({currency})
                    </label>
                    <Input
                      type="number"
                      min={0}
                      value={customPrice}
                      onChange={(e) => setCustomPrice(Number(e.target.value))}
                      required
                    />
                  </div>
                </div>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Start date *</label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Activation</label>
                <Select
                  value={activationMode}
                  onValueChange={(v) =>
                    setActivationMode(v as 'offline_paid' | 'online_pending')
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="offline_paid">
                      Paid Offline (Activate Now)
                    </SelectItem>
                    <SelectItem value="online_pending">
                      Pending Online Payment
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {computedEndDate ? (
              <p className="text-xs text-gray-500">
                Expiry date: <strong>{computedEndDate}</strong> · Payable:{' '}
                <strong>
                  {selectedPlan ? selectedPlan.currency : currency}{' '}
                  {(selectedPlan
                    ? Number(selectedPlan.price)
                    : customPrice
                  ).toLocaleString('en-IN')}
                </strong>
              </p>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssignOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending || !memberId}>
                {isPending ? (
                  <Loader2Icon className="w-4 h-4 animate-spin" />
                ) : (
                  'Assign Membership'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(renewTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRenewTarget(null);
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Renew Membership</DialogTitle>
            <DialogDescription>
              Retains historical records for {renewTarget?.members?.full_name}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenew} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Renewal plan</label>
              <Select
                value={renewPlanChoice}
                onValueChange={setRenewPlanChoice}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {activePlans.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.duration} {p.duration_unit} · {p.currency}{' '}
                      {Number(p.price).toLocaleString('en-IN')})
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM_PLAN_VALUE}>
                    Custom duration &amp; price
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {renewPlanChoice === CUSTOM_PLAN_VALUE ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Duration</label>
                  <Input
                    type="number"
                    min={1}
                    value={renewCustomDuration}
                    onChange={(e) =>
                      setRenewCustomDuration(Number(e.target.value))
                    }
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Unit</label>
                  <Select
                    value={renewCustomUnit}
                    onValueChange={(v) => setRenewCustomUnit(v as DurationUnit)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="days">Days</SelectItem>
                      <SelectItem value="weeks">Weeks</SelectItem>
                      <SelectItem value="months">Months</SelectItem>
                      <SelectItem value="years">Years</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">
                    Price ({currency})
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={renewCustomPrice}
                    onChange={(e) => setRenewCustomPrice(Number(e.target.value))}
                    required
                  />
                </div>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Start date *</label>
                <Input
                  type="date"
                  value={renewStartDate}
                  onChange={(e) => setRenewStartDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Activation</label>
                <Select
                  value={renewActivationMode}
                  onValueChange={(v) =>
                    setRenewActivationMode(
                      v as 'offline_paid' | 'online_pending',
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="offline_paid">
                      Paid Offline (Activate Now)
                    </SelectItem>
                    <SelectItem value="online_pending">
                      Pending Online Payment
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenewTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                Confirm Renewal
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
