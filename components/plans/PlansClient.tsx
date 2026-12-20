'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircleIcon,
  CheckIcon,
  Edit2Icon,
  Loader2Icon,
  PackageIcon,
  PlusIcon,
} from 'lucide-react';
import type { MembershipPlanRow } from '@/models/database';
import {
  membershipPlanSchema,
  type MembershipPlanInput,
} from '@/schemas/membership';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
import { Input } from '@/components/shared/ui/input';
import { Textarea } from '@/components/shared/ui/textarea';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/shared/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/shared/ui/dialog';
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

interface PlansClientProps {
  plans: MembershipPlanRow[];
  defaultCurrency: string;
  canManage: boolean;
}

const PRESETS: Array<{
  label: string;
  duration: number;
  durationUnit: 'months' | 'years';
}> = [
  { label: 'Monthly', duration: 1, durationUnit: 'months' },
  { label: 'Quarterly', duration: 3, durationUnit: 'months' },
  { label: 'Half-yearly', duration: 6, durationUnit: 'months' },
  { label: 'Yearly', duration: 1, durationUnit: 'years' },
];

/**
 * Membership plans catalog with preset durations, create/edit modal, and activate/deactivate toggles.
 */
export function PlansClient({
  plans,
  defaultCurrency,
  canManage,
}: PlansClientProps) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MembershipPlanRow | null>(null);
  const [featuresText, setFeaturesText] = useState('');
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<MembershipPlanInput>({
    resolver: zodResolver(membershipPlanSchema),
    defaultValues: {
      name: '',
      description: '',
      duration: 1,
      durationUnit: 'months',
      price: 1500,
      currency: defaultCurrency,
      features: [],
      status: 'active',
    },
  });

  function openCreateDialog() {
    setEditingPlan(null);
    setFeaturesText('');
    setServerError(null);
    form.reset({
      name: '',
      description: '',
      duration: 1,
      durationUnit: 'months',
      price: 1500,
      currency: defaultCurrency,
      features: [],
      status: 'active',
    });
    setDialogOpen(true);
  }

  function openEditDialog(plan: MembershipPlanRow) {
    setEditingPlan(plan);
    setFeaturesText((plan.features ?? []).join('\n'));
    setServerError(null);
    form.reset({
      name: plan.name,
      description: plan.description ?? '',
      duration: plan.duration,
      durationUnit: plan.duration_unit,
      price: Number(plan.price),
      currency: plan.currency,
      features: plan.features ?? [],
      status: plan.status,
    });
    setDialogOpen(true);
  }

  function onSubmit(values: MembershipPlanInput) {
    setServerError(null);
    const parsedFeatures = featuresText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    startTransition(async () => {
      const endpoint = editingPlan
        ? `/api/plans/${editingPlan.id}`
        : '/api/plans';
      const method = editingPlan ? 'PATCH' : 'POST';

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...values,
          features: parsedFeatures,
        }),
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setServerError(data.error ?? 'Unable to save plan.');
        return;
      }

      setDialogOpen(false);
      router.refresh();
    });
  }

  function toggleStatus(plan: MembershipPlanRow) {
    const nextStatus = plan.status === 'active' ? 'inactive' : 'active';

    startTransition(async () => {
      await fetch(`/api/plans/${plan.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {plans.length} membership {plans.length === 1 ? 'plan' : 'plans'}.
          Editing a plan never alters historical membership snapshots.
        </p>

        {canManage ? (
          <Button onClick={openCreateDialog}>
            <PlusIcon className="w-4 h-4 mr-1.5" />
            Create Plan
          </Button>
        ) : null}
      </div>

      {plans.length === 0 ? (
        <Card className="border-gray-200 dark:border-gray-800">
          <CardContent className="py-12 flex flex-col items-center text-center text-gray-500">
            <PackageIcon className="w-10 h-10 mb-3 opacity-50" />
            <p className="font-medium text-gray-900 dark:text-gray-100">
              No membership plans yet
            </p>
            <p className="text-sm mt-1">
              Create your first monthly, quarterly, half-yearly, yearly, or
              custom plan.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <Card
              key={plan.id}
              className="flex flex-col justify-between border-gray-200 dark:border-gray-800"
            >
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                  <Badge
                    variant={
                      plan.status === 'active' ? 'default' : 'secondary'
                    }
                  >
                    {plan.status}
                  </Badge>
                </div>
                <CardDescription>
                  {plan.duration} {plan.duration_unit} · {plan.currency}{' '}
                  {Number(plan.price).toLocaleString('en-IN')}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {plan.description ? (
                  <p className="text-gray-600 dark:text-gray-400">
                    {plan.description}
                  </p>
                ) : null}
                {plan.features.length > 0 ? (
                  <ul className="space-y-1">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-center gap-2">
                        <CheckIcon className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </CardContent>
              {canManage ? (
                <CardFooter className="gap-2 pt-4 border-t border-gray-100 dark:border-gray-800">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isPending}
                    onClick={() => openEditDialog(plan)}
                  >
                    <Edit2Icon className="w-3.5 h-3.5 mr-1.5" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    onClick={() => toggleStatus(plan)}
                  >
                    {plan.status === 'active' ? 'Deactivate' : 'Activate'}
                  </Button>
                </CardFooter>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingPlan ? 'Edit Membership Plan' : 'Create Membership Plan'}
            </DialogTitle>
            <DialogDescription>
              Configure duration, pricing, and included features.
            </DialogDescription>
          </DialogHeader>

          {serverError ? (
            <Alert variant="destructive">
              <AlertCircleIcon className="h-4 w-4" />
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <Button
                key={preset.label}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  form.setValue('duration', preset.duration);
                  form.setValue('durationUnit', preset.durationUnit);
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Plan name *</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Quarterly Strength Pro"
                        disabled={isPending}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Full gym floor + group classes"
                        disabled={isPending}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="duration"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Duration *</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={1}
                          disabled={isPending}
                          value={field.value}
                          onChange={(e) =>
                            field.onChange(Number(e.target.value))
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="durationUnit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Unit *</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={isPending}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="days">Days</SelectItem>
                          <SelectItem value="weeks">Weeks</SelectItem>
                          <SelectItem value="months">Months</SelectItem>
                          <SelectItem value="years">Years</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Price *</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          disabled={isPending}
                          value={field.value}
                          onChange={(e) =>
                            field.onChange(Number(e.target.value))
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="currency"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Currency *</FormLabel>
                      <FormControl>
                        <Input disabled={isPending} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  Features (one per line)
                </label>
                <Textarea
                  rows={3}
                  placeholder={'Gym floor access\nLocker room\nBody composition check'}
                  value={featuresText}
                  onChange={(e) => setFeaturesText(e.target.value)}
                  disabled={isPending}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? (
                    <>
                      <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Plan'
                  )}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
