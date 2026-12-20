'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircleIcon, CheckCircle2Icon, Loader2Icon } from 'lucide-react';
import { forgotPasswordAction } from '@/app/(auth)/actions';
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from '@/schemas/auth';
import { Button } from '@/components/shared/ui/button';
import { Input } from '@/components/shared/ui/input';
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
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/shared/ui/form';

/**
 * Form to request a password reset email via Supabase Auth.
 */
export function ForgotPasswordForm() {
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    },
  });

  function onSubmit(values: ForgotPasswordInput) {
    setServerError(null);
    setSuccessMessage(null);

    startTransition(async () => {
      const result = await forgotPasswordAction({ email: values.email });

      if (!result.success) {
        setServerError(result.message ?? 'Unable to send reset link.');
        return;
      }

      setSuccessMessage(
        result.message ?? 'Check your inbox for a password reset link.',
      );
      form.reset();
    });
  }

  return (
    <Card className="w-full max-w-md border-gray-200 dark:border-gray-800 shadow-lg">
      <CardHeader className="space-y-1">
        <CardTitle className="text-2xl font-semibold">
          Reset your password
        </CardTitle>
        <CardDescription>
          Enter your account email and we&apos;ll send a recovery link.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {serverError ? (
          <Alert variant="destructive" className="mb-4">
            <AlertCircleIcon className="h-4 w-4" />
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        ) : null}

        {successMessage ? (
          <Alert className="mb-4 border-emerald-500/50 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2Icon className="h-4 w-4" />
            <AlertDescription>{successMessage}</AlertDescription>
          </Alert>
        ) : null}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="owner@yourgym.com"
                      autoComplete="email"
                      disabled={isPending}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button type="submit" className="w-full" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                  Sending link...
                </>
              ) : (
                'Send reset link'
              )}
            </Button>
          </form>
        </Form>
      </CardContent>
      <CardFooter className="justify-center text-sm text-gray-600 dark:text-gray-400">
        Remembered your password?{' '}
        <Link
          href="/login"
          className="ml-1 font-medium text-primary-600 hover:underline dark:text-primary-400"
        >
          Back to sign in
        </Link>
      </CardFooter>
    </Card>
  );
}
