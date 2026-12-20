'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  Loader2Icon,
  LockIcon,
} from 'lucide-react';
import { updateGymSettingsAction } from '@/app/settings/actions';
import { INDIA_STATES_AND_UTS } from '@/lib/constants/india';
import type { GymSummary, OperationalSettings } from '@/models/tenant';
import {
  gymSettingsUpdateSchema,
  type GymSettingsUpdateInput,
} from '@/schemas/gym';
import { IndianPhoneInput } from '@/components/shared/IndianPhoneInput';
import { Button } from '@/components/shared/ui/button';
import { Input } from '@/components/shared/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/shared/ui/select';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';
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

interface GymSettingsFormProps {
  gym: GymSummary;
  operations: OperationalSettings;
  canEdit: boolean;
}

/**
 * Gym profile and operational defaults form guarded by role-based permissions.
 */
export function GymSettingsForm({
  gym,
  operations,
  canEdit,
}: GymSettingsFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const form = useForm<GymSettingsUpdateInput>({
    resolver: zodResolver(gymSettingsUpdateSchema),
    defaultValues: {
      name: gym.name,
      email: gym.email,
      phone: gym.phone,
      address: gym.address,
      city: gym.city,
      state: gym.state,
      country: gym.country,
      currency: gym.currency,
      timezone: gym.timezone,
      weekdaysHours: gym.businessHours.weekdays,
      weekendsHours: gym.businessHours.weekends,
      trialDefaultDays: operations.trial_default_days,
      receiptPrefix: operations.receipt_prefix,
      renewalReminderDays: operations.renewal_reminder_days,
    },
  });

  function onSubmit(values: GymSettingsUpdateInput) {
    if (!canEdit) {
      return;
    }

    setFeedback(null);

    startTransition(async () => {
      const result = await updateGymSettingsAction(values);

      if (!result.success) {
        setFeedback({ type: 'error', message: result.message });
        return;
      }

      setFeedback({ type: 'success', message: result.message });
      router.refresh();
    });
  }

  const disabled = !canEdit || isPending;

  return (
    <Card className="border-gray-200 dark:border-gray-800">
      <CardHeader>
        <CardTitle>Gym Profile &amp; Operational Defaults</CardTitle>
        <CardDescription>
          Configure workspace details, regional settings, and trial/receipt
          defaults for {gym.name}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!canEdit ? (
          <Alert className="mb-4">
            <LockIcon className="h-4 w-4" />
            <AlertDescription>
              Read-only view: only Gym Owners or Managers with{' '}
              <code>settings:manage</code> permission can modify workspace
              settings.
            </AlertDescription>
          </Alert>
        ) : null}

        {feedback ? (
          <Alert
            variant={feedback.type === 'error' ? 'destructive' : 'default'}
            className={
              feedback.type === 'success'
                ? 'mb-4 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                : 'mb-4'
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

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Gym name</FormLabel>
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
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Contact email</FormLabel>
                      <FormControl>
                        <Input type="email" disabled={disabled} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phone number (+91)</FormLabel>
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

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  control={form.control}
                  name="city"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>City</FormLabel>
                      <FormControl>
                        <Input disabled={disabled} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="state"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>State / UT</FormLabel>
                      <Select
                        disabled={disabled}
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select state" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className="max-h-64">
                          {field.value &&
                          !(INDIA_STATES_AND_UTS as readonly string[]).includes(
                            field.value,
                          ) ? (
                            <SelectItem value={field.value}>
                              {field.value}
                            </SelectItem>
                          ) : null}
                          {INDIA_STATES_AND_UTS.map((stateName) => (
                            <SelectItem key={stateName} value={stateName}>
                              {stateName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="country"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Country</FormLabel>
                      <FormControl>
                        <Input disabled={disabled} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="currency"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Currency</FormLabel>
                      <FormControl>
                        <Input disabled={disabled} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="timezone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Timezone</FormLabel>
                      <FormControl>
                        <Input disabled={disabled} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="weekdaysHours"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Weekday hours</FormLabel>
                      <FormControl>
                        <Input disabled={disabled} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="weekendsHours"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Weekend hours</FormLabel>
                      <FormControl>
                        <Input disabled={disabled} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className="border-t border-gray-200 dark:border-gray-800 pt-6">
              <h3 className="text-base font-medium mb-4">
                Operational Defaults
              </h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  control={form.control}
                  name="trialDefaultDays"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Default trial days</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={1}
                          max={60}
                          disabled={disabled}
                          value={field.value}
                          onChange={(event) => {
                            field.onChange(Number(event.target.value));
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="receiptPrefix"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Receipt prefix</FormLabel>
                      <FormControl>
                        <Input disabled={disabled} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="renewalReminderDays"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Renewal reminder days</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={1}
                          max={30}
                          disabled={disabled}
                          value={field.value}
                          onChange={(event) => {
                            field.onChange(Number(event.target.value));
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {canEdit ? (
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                    Saving settings...
                  </>
                ) : (
                  'Save settings'
                )}
              </Button>
            ) : null}
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
