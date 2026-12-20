'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  CheckCircle2Icon,
  CreditCardIcon,
  HistoryIcon,
  Loader2Icon,
  SparklesIcon,
  UserCheckIcon,
} from 'lucide-react';
import type {
  AuditLogRow,
  MemberRow,
  MembershipRow,
  PaymentRow,
  TrialRow,
} from '@/models/database';
import type { MemberStatus } from '@/models/member';
import type { MembershipStatus, TrialStatus } from '@/models/membership';
import { memberFormSchema, type MemberFormInput } from '@/schemas/member';
import { MemberStatusBadge } from '@/components/members/MemberStatusBadge';
import { IndianPhoneInput } from '@/components/shared/IndianPhoneInput';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
import { Input } from '@/components/shared/ui/input';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/shared/ui/alert-dialog';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/shared/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/shared/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/shared/ui/select';

interface MemberProfileClientProps {
  member: MemberRow;
  activity: AuditLogRow[];
  memberships: Array<MembershipRow & { effective_status: MembershipStatus }>;
  trials: Array<TrialRow & { effective_status: TrialStatus }>;
  payments: Array<
    PaymentRow & {
      receipts:
        | Array<{ id: string; receipt_number: string }>
        | { id: string; receipt_number: string }
        | null;
    }
  >;
  canEdit: boolean;
}

/**
 * Member profile view with personal info editing, status management, and history sections.
 */
export function MemberProfileClient({
  member,
  activity,
  memberships,
  trials,
  payments,
  canEdit,
}: MemberProfileClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const form = useForm<MemberFormInput>({
    resolver: zodResolver(memberFormSchema),
    defaultValues: {
      fullName: member.full_name,
      phone: member.phone,
      email: member.email ?? '',
      dateOfBirth: member.date_of_birth ?? '',
      gender: member.gender ?? '',
      address: member.address ?? '',
      emergencyContact: member.emergency_contact ?? '',
      photoUrl: member.photo_url ?? '',
      joiningDate: member.joining_date,
    },
  });

  function onSaveProfile(values: MemberFormInput) {
    if (!canEdit) {
      return;
    }

    setFeedback(null);

    startTransition(async () => {
      const response = await fetch(`/api/members/${member.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setFeedback({
          type: 'error',
          message: data.error ?? 'Unable to update member.',
        });
        return;
      }

      setFeedback({ type: 'success', message: 'Member profile updated.' });
      router.refresh();
    });
  }

  function handleStatusChange(nextStatus: MemberStatus) {
    if (!canEdit) {
      return;
    }

    setFeedback(null);

    startTransition(async () => {
      const response = await fetch(`/api/members/${member.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setFeedback({
          type: 'error',
          message: data.error ?? 'Unable to update status.',
        });
        return;
      }

      setFeedback({
        type: 'success',
        message: `Member status updated to ${nextStatus}.`,
      });
      router.refresh();
    });
  }

  const disabled = !canEdit || isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" asChild>
            <Link href="/members">
              <ArrowLeftIcon className="w-4 h-4 mr-1.5" />
              Back to Members
            </Link>
          </Button>
          <span className="font-mono text-xs text-gray-500 dark:text-gray-400">
            {member.member_code}
          </span>
          <MemberStatusBadge status={member.status} />
        </div>

        {canEdit ? (
          <div className="flex flex-wrap items-center gap-2">
            {member.status !== 'active' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={() => handleStatusChange('active')}
              >
                Reactivate
              </Button>
            ) : null}

            {member.status !== 'inactive' ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isPending}
                  >
                    Deactivate
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Deactivate member?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This marks {member.full_name} as inactive while retaining
                      all historical membership and payment records.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => handleStatusChange('inactive')}
                    >
                      Confirm Deactivate
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : null}

            {member.status !== 'suspended' ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={isPending}
                  >
                    Suspend
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Suspend member?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This suspends {member.full_name} in the member directory.
                      You can reactivate them later without losing history.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => handleStatusChange('suspended')}
                    >
                      Confirm Suspend
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : null}
          </div>
        ) : null}
      </div>

      {feedback ? (
        <Alert
          variant={feedback.type === 'error' ? 'destructive' : 'default'}
          className={
            feedback.type === 'success'
              ? 'border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
              : ''
          }
        >
          {feedback.type === 'error' ? (
            <AlertCircleIcon className="h-4 w-4" />
          ) : (
            <CheckCircle2Icon className="h-4 w-4" />
          )}
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 border-gray-200 dark:border-gray-800">
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
            <CardDescription>
              Registered on {member.joining_date} · Code {member.member_code}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSaveProfile)}
                className="space-y-4"
              >
                <FormField
                  control={form.control}
                  name="fullName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Full name</FormLabel>
                      <FormControl>
                        <Input disabled={disabled} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="phone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Phone (+91)</FormLabel>
                        <FormControl>
                          <IndianPhoneInput
                            disabled={disabled}
                            value={field.value}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            name={field.name}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input type="email" disabled={disabled} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField
                    control={form.control}
                    name="dateOfBirth"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Date of birth</FormLabel>
                        <FormControl>
                          <Input type="date" disabled={disabled} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="gender"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Gender</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value || ''}
                          disabled={disabled}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Not set" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="male">Male</SelectItem>
                            <SelectItem value="female">Female</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                            <SelectItem value="prefer_not_to_say">
                              Prefer not to say
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="joiningDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Joining date</FormLabel>
                        <FormControl>
                          <Input type="date" disabled={disabled} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="address"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Address</FormLabel>
                      <FormControl>
                        <Input disabled={disabled} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="emergencyContact"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Emergency contact</FormLabel>
                      <FormControl>
                        <Input disabled={disabled} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {canEdit ? (
                  <Button type="submit" disabled={isPending}>
                    {isPending ? (
                      <>
                        <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      'Save changes'
                    )}
                  </Button>
                ) : null}
              </form>
            </Form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="border-gray-200 dark:border-gray-800">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2 text-base">
                <UserCheckIcon className="w-4 h-4 text-primary-500" />
                Memberships
              </CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/memberships">Manage</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {memberships.length === 0 ? (
                <p className="text-gray-500 dark:text-gray-400">
                  No memberships recorded yet.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {memberships.map((ms) => (
                    <li
                      key={ms.id}
                      className="flex items-center justify-between gap-2 border-b border-gray-100 dark:border-gray-800 pb-2 last:border-0 last:pb-0"
                    >
                      <div>
                        <div className="font-medium">
                          {ms.plan_name_snapshot}
                        </div>
                        <div className="text-xs text-gray-500">
                          {ms.start_date} → {ms.end_date} ·{' '}
                          {ms.currency_snapshot}{' '}
                          {Number(ms.price_snapshot).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <Badge variant="outline">
                        {ms.effective_status.replace('_', ' ')}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="border-gray-200 dark:border-gray-800">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2 text-base">
                <SparklesIcon className="w-4 h-4 text-sky-500" />
                Trials
              </CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/trials">Manage</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {trials.length === 0 ? (
                <p className="text-gray-500 dark:text-gray-400">
                  No trials recorded yet.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {trials.map((tr) => (
                    <li
                      key={tr.id}
                      className="flex items-center justify-between gap-2 border-b border-gray-100 dark:border-gray-800 pb-2 last:border-0 last:pb-0"
                    >
                      <div>
                        <div className="font-medium">
                          {tr.start_date} → {tr.end_date}
                        </div>
                        {tr.notes ? (
                          <div className="text-xs text-gray-500 truncate max-w-[180px]">
                            {tr.notes}
                          </div>
                        ) : null}
                      </div>
                      <Badge variant="outline">{tr.effective_status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="border-gray-200 dark:border-gray-800">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2 text-base">
                <CreditCardIcon className="w-4 h-4 text-primary-500" />
                Payment History
              </CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/payments">Manage</Link>
              </Button>
            </CardHeader>
            <CardContent className="text-sm">
              {payments.length === 0 ? (
                <p className="text-gray-500 dark:text-gray-400">
                  No payments recorded yet.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {payments.map((pm) => {
                    const receiptObj = Array.isArray(pm.receipts)
                      ? (pm.receipts[0] ?? null)
                      : pm.receipts;

                    return (
                      <li
                        key={pm.id}
                        className="flex items-center justify-between gap-2 border-b border-gray-100 dark:border-gray-800 pb-2 last:border-0 last:pb-0"
                      >
                        <div>
                          <div className="font-medium">
                            {pm.currency}{' '}
                            {Number(pm.amount).toLocaleString('en-IN')} ·{' '}
                            <span className="uppercase text-xs">
                              {pm.payment_method.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="text-xs text-gray-500">
                            {new Date(
                              pm.paid_at ?? pm.created_at,
                            ).toLocaleDateString()}
                            {receiptObj ? (
                              <>
                                {' '}
                                ·{' '}
                                <Link
                                  href={`/receipts/${receiptObj.id}`}
                                  className="text-primary-600 hover:underline dark:text-primary-400 font-mono"
                                >
                                  {receiptObj.receipt_number}
                                </Link>
                              </>
                            ) : null}
                          </div>
                        </div>
                        <Badge variant="outline">
                          {pm.payment_status.replace('_', ' ')}
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="border-gray-200 dark:border-gray-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <HistoryIcon className="w-4 h-4 text-primary-500" />
                Activity History
              </CardTitle>
            </CardHeader>
            <CardContent>
              {activity.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  No recorded events yet.
                </p>
              ) : (
                <ul className="space-y-2.5 text-sm">
                  {activity.map((event) => (
                    <li
                      key={event.id}
                      className="border-l-2 border-primary-500/40 pl-3 py-0.5"
                    >
                      <div className="font-medium text-gray-900 dark:text-gray-100">
                        {event.action}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">
                        {new Date(event.created_at).toLocaleString()}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
