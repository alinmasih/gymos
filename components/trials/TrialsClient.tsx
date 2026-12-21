'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircleIcon,
  ArrowRightCircleIcon,
  CalendarPlusIcon,
  Loader2Icon,
  PlusIcon,
  SparklesIcon,
  XCircleIcon,
} from 'lucide-react';
import type { MembershipPlanRow, TrialRow } from '@/models/database';
import type { TrialStatus } from '@/models/membership';
import { calculateEndDate } from '@/lib/memberships/lifecycle';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
import { Input } from '@/components/shared/ui/input';
import { Textarea } from '@/components/shared/ui/textarea';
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

export type EnrichedTrial = TrialRow & {
  effective_status: TrialStatus;
  members: { id: string; full_name: string; member_code: string; phone: string } | null;
};

interface TrialsClientProps {
  trials: EnrichedTrial[];
  members: Array<{ id: string; full_name: string; member_code: string }>;
  activePlans: MembershipPlanRow[];
  defaultTrialDays: number;
  today: string;
  canManageTrials: boolean;
  canCreateMemberships: boolean;
}

const TRIAL_BADGE_STYLE: Record<TrialStatus, string> = {
  upcoming: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  active: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  expired: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  converted: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  cancelled: 'bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30',
};

/**
 * Free trials management UI supporting creation, extension, cancellation, and conversion to memberships.
 */
export function TrialsClient({
  trials,
  members,
  activePlans,
  defaultTrialDays,
  today,
  canManageTrials,
  canCreateMemberships,
}: TrialsClientProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [extendTarget, setExtendTarget] = useState<EnrichedTrial | null>(null);
  const [convertTarget, setConvertTarget] = useState<EnrichedTrial | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Create form state
  const [memberMode, setMemberMode] = useState<'new' | 'existing'>(
    members.length === 0 ? 'new' : 'existing',
  );
  const [memberId, setMemberId] = useState(members[0]?.id ?? '');
  const [newFullName, setNewFullName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [durationDays, setDurationDays] = useState(defaultTrialDays);
  const [notes, setNotes] = useState('');

  // Extend form state
  const [newEndDate, setNewEndDate] = useState('');

  // Convert form state
  const [convertPlanId, setConvertPlanId] = useState(activePlans[0]?.id ?? '');
  const [convertStartDate, setConvertStartDate] = useState(today);
  const [activationMode, setActivationMode] = useState<
    'offline_paid' | 'online_pending'
  >('offline_paid');

  const filtered = trials.filter((trial) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'no_response') {
      return trial.follow_up_status === 'no_response';
    }
    return trial.effective_status === statusFilter;
  });

  const previewEndDate =
    startDate && durationDays > 0
      ? calculateEndDate({
          startDate,
          duration: durationDays,
          durationUnit: 'days',
        })
      : '';

  function handleCreateTrial(event: React.FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      const payload =
        memberMode === 'new'
          ? {
              newMember: {
                fullName: newFullName,
                phone: newPhone,
                email: newEmail,
              },
              startDate,
              durationDays,
              notes,
            }
          : {
              memberId,
              startDate,
              durationDays,
              notes,
            };

      const response = await fetch('/api/trials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Failed to create trial.');
        return;
      }

      setCreateOpen(false);
      setNewFullName('');
      setNewPhone('');
      setNewEmail('');
      setNotes('');
      router.refresh();
    });
  }

  function handleExtendTrial(event: React.FormEvent) {
    event.preventDefault();
    if (!extendTarget) {
      return;
    }
    setErrorMessage(null);

    startTransition(async () => {
      const response = await fetch(`/api/trials/${extendTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'extend',
          newEndDate,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Failed to extend trial.');
        return;
      }

      setExtendTarget(null);
      router.refresh();
    });
  }

  function handleCancelTrial(trialId: string) {
    setErrorMessage(null);

    startTransition(async () => {
      const response = await fetch(`/api/trials/${trialId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel' }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Failed to cancel trial.');
        return;
      }

      router.refresh();
    });
  }

  function handleConvertTrial(event: React.FormEvent) {
    event.preventDefault();
    if (!convertTarget) {
      return;
    }
    setErrorMessage(null);

    startTransition(async () => {
      const response = await fetch(`/api/trials/${convertTarget.id}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: convertPlanId,
          startDate: convertStartDate,
          activationMode,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Failed to convert trial.');
        return;
      }

      setConvertTarget(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Filter status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All trial statuses</SelectItem>
            <SelectItem value="upcoming">Upcoming</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="no_response">Did Not Respond</SelectItem>
            <SelectItem value="converted">Converted</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>

        {canManageTrials ? (
          <Button
            onClick={() => {
              setErrorMessage(null);
              setCreateOpen(true);
            }}
          >
            <PlusIcon className="w-4 h-4 mr-1.5" />
            Create Trial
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
              <SparklesIcon className="w-10 h-10 mb-3 opacity-50" />
              <p className="font-medium text-gray-900 dark:text-gray-100">
                No trials found
              </p>
              <p className="text-sm mt-1">
                Create a free trial for a prospective member to track
                conversions.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Start Date</TableHead>
                  <TableHead>End Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((trial) => {
                  const isModifiable =
                    trial.effective_status !== 'converted' &&
                    trial.effective_status !== 'cancelled';

                  return (
                    <TableRow key={trial.id}>
                      <TableCell className="font-medium">
                        {trial.members ? (
                          <Link
                            href={`/members/${trial.members.id}`}
                            className="hover:underline text-primary-600 dark:text-primary-400"
                          >
                            {trial.members.full_name}
                          </Link>
                        ) : (
                          'Unknown member'
                        )}
                      </TableCell>
                      <TableCell>{trial.start_date}</TableCell>
                      <TableCell>{trial.end_date}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={TRIAL_BADGE_STYLE[trial.effective_status]}
                          >
                            {trial.effective_status}
                          </Badge>
                          {trial.follow_up_status === 'no_response' ? (
                            <Badge
                              variant="outline"
                              className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                            >
                              Did not respond ({trial.follow_up_count}/5)
                            </Badge>
                          ) : trial.follow_up_status === 'awaiting_response' ? (
                            <Badge
                              variant="outline"
                              className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                            >
                              Awaiting response
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-gray-500 max-w-[200px] truncate">
                        {trial.notes ?? '—'}
                      </TableCell>
                      <TableCell className="text-right space-x-1">
                        {isModifiable && canManageTrials ? (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isPending}
                              onClick={() => {
                                setErrorMessage(null);
                                setExtendTarget(trial);
                                setNewEndDate(
                                  calculateEndDate({
                                    startDate: trial.end_date,
                                    duration: 3,
                                    durationUnit: 'days',
                                  }),
                                );
                              }}
                            >
                              <CalendarPlusIcon className="w-3.5 h-3.5 mr-1" />
                              Extend
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isPending}
                              onClick={() => handleCancelTrial(trial.id)}
                            >
                              <XCircleIcon className="w-3.5 h-3.5 mr-1" />
                              Cancel
                            </Button>
                          </>
                        ) : null}
                        {isModifiable &&
                        canCreateMemberships &&
                        activePlans.length > 0 ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending}
                            onClick={() => {
                              setErrorMessage(null);
                              setConvertTarget(trial);
                              setConvertStartDate(today);
                            }}
                          >
                            <ArrowRightCircleIcon className="w-3.5 h-3.5 mr-1" />
                            Convert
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
            <DialogTitle>Create Free Trial</DialogTitle>
            <DialogDescription>
              Start or schedule a free trial for a gym member.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTrial} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-md bg-muted p-1">
              <button
                type="button"
                onClick={() => setMemberMode('new')}
                className={`rounded px-3 py-1.5 text-sm font-medium transition ${
                  memberMode === 'new'
                    ? 'bg-background shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                New Member
              </button>
              <button
                type="button"
                disabled={members.length === 0}
                onClick={() => setMemberMode('existing')}
                className={`rounded px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 ${
                  memberMode === 'existing'
                    ? 'bg-background shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Existing Member
              </button>
            </div>

            {memberMode === 'new' ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Full Name *</label>
                  <Input
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    required
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Phone *</label>
                    <Input
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Email</label>
                    <Input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="For automated trial emails"
                    />
                  </div>
                </div>
              </div>
            ) : (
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
            )}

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
                <label className="text-sm font-medium">Duration (days) *</label>
                <Input
                  type="number"
                  min={1}
                  max={90}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                  required
                />
              </div>
            </div>

            {previewEndDate ? (
              <p className="text-xs text-gray-500">
                Trial end date: <strong>{previewEndDate}</strong>
              </p>
            ) : null}

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Notes</label>
              <Textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Goals, preferred slot, trainer notes..."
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
                ) : (
                  'Create Trial'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(extendTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setExtendTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Extend Trial</DialogTitle>
            <DialogDescription>
              Current end date: {extendTarget?.end_date}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleExtendTrial} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">New end date *</label>
              <Input
                type="date"
                value={newEndDate}
                onChange={(e) => setNewEndDate(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setExtendTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                Save Extension
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(convertTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setConvertTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Convert Trial to Membership</DialogTitle>
            <DialogDescription>
              Select a membership plan for{' '}
              {convertTarget?.members?.full_name ?? 'this member'}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConvertTrial} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Membership plan *</label>
              <Select value={convertPlanId} onValueChange={setConvertPlanId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select plan" />
                </SelectTrigger>
                <SelectContent>
                  {activePlans.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.duration} {p.duration_unit} · {p.currency}{' '}
                      {Number(p.price).toLocaleString('en-IN')})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Start date *</label>
                <Input
                  type="date"
                  value={convertStartDate}
                  onChange={(e) => setConvertStartDate(e.target.value)}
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

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setConvertTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending || !convertPlanId}>
                Convert Trial
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
