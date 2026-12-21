'use client';

import { useState } from 'react';
import { CheckCircle2Icon, Loader2Icon, ShieldCheckIcon } from 'lucide-react';
import { Button } from '@/components/shared/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/shared/ui/card';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';

interface PlanOption {
  id: string;
  name: string;
  description: string | null;
  duration: number;
  duration_unit: string;
  price: number;
  currency: string;
  features: string[];
}

interface EnrollClientProps {
  token: string;
  gymName: string;
  gymCity: string;
  gymPhone: string;
  memberName: string;
  contextLabel: string;
  plans: PlanOption[];
  defaultPlanId: string;
  alreadyConverted: boolean;
  justPaid: boolean;
}

/**
 * Public mobile-first plan selection and Razorpay checkout launcher for trial conversions and renewals.
 */
export function EnrollClient({
  token,
  gymName,
  gymCity,
  gymPhone,
  memberName,
  contextLabel,
  plans,
  defaultPlanId,
  alreadyConverted,
  justPaid,
}: EnrollClientProps) {
  const [selectedPlanId, setSelectedPlanId] = useState(defaultPlanId);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (alreadyConverted || justPaid) {
    return (
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
            <CheckCircle2Icon className="h-6 w-6" />
          </div>
          <CardTitle>
            {alreadyConverted ? 'Membership Active' : 'Payment Submitted'}
          </CardTitle>
          <CardDescription>
            Thank you, {memberName}! Your payment with {gymName} is being
            confirmed. You will receive your receipt on WhatsApp shortly.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-center text-sm text-muted-foreground">
          Questions? Contact {gymName} at {gymPhone}.
        </CardContent>
      </Card>
    );
  }

  async function handleCheckout() {
    if (!selectedPlanId) return;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/public/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, planId: selectedPlanId }),
      });

      const data = (await response.json()) as {
        paymentLinkUrl?: string;
        error?: string;
      };

      if (!response.ok || !data.paymentLinkUrl) {
        setErrorMessage(data.error ?? 'Unable to create payment link.');
        setIsSubmitting(false);
        return;
      }

      window.location.href = data.paymentLinkUrl;
    } catch {
      setErrorMessage('Network error while starting payment. Please try again.');
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="text-xs font-semibold uppercase tracking-wider text-primary">
          {gymName} • {gymCity}
        </div>
        <CardTitle className="text-2xl">{contextLabel}</CardTitle>
        <CardDescription>
          Hi {memberName}, choose a membership plan below to proceed to secure
          Razorpay payment.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {errorMessage && (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}

        {plans.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No active plans are currently available. Please contact {gymName} at{' '}
            {gymPhone}.
          </p>
        ) : (
          <div className="grid gap-3">
            {plans.map((plan) => {
              const isSelected = plan.id === selectedPlanId;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`w-full rounded-lg border p-4 text-left transition ${
                    isSelected
                      ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                      : 'border-border hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="font-semibold">{plan.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {plan.duration} {plan.duration_unit}
                      </div>
                      {plan.description && (
                        <p className="mt-1 text-sm text-muted-foreground">
                          {plan.description}
                        </p>
                      )}
                    </div>
                    <div className="text-right font-bold">
                      {plan.currency} {Number(plan.price).toLocaleString('en-IN')}
                    </div>
                  </div>
                  {plan.features.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                      {plan.features.map((feat, idx) => (
                        <li
                          key={idx}
                          className="rounded bg-muted px-2 py-0.5"
                        >
                          {feat}
                        </li>
                      ))}
                    </ul>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <Button
          onClick={handleCheckout}
          disabled={!selectedPlanId || isSubmitting || plans.length === 0}
          className="w-full"
          size="lg"
        >
          {isSubmitting ? (
            <>
              <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
              Preparing Razorpay Checkout...
            </>
          ) : (
            'Proceed to Pay with Razorpay'
          )}
        </Button>

        <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheckIcon className="h-4 w-4" />
          Secured by Razorpay • Instant WhatsApp Receipt
        </div>
      </CardContent>
    </Card>
  );
}
