'use server';

import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getPublicEnv } from '@/lib/env';
import { sanitizeRedirectPath } from '@/lib/auth/redirects';
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signUpSchema,
} from '@/schemas/auth';

export interface AuthActionResult {
  success: boolean;
  message?: string;
  redirectTo?: string;
}

/**
 * Authenticates an existing user with email and password.
 */
export async function loginAction({
  email,
  password,
  nextPath,
}: {
  email: string;
  password: string;
  nextPath?: string;
}): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse({ email, password });

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Invalid login credentials.',
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return {
      success: false,
      message: error.message,
    };
  }

  const safeRedirect = sanitizeRedirectPath({
    nextPath,
    fallback: '/dashboard',
  });

  return {
    success: true,
    redirectTo: safeRedirect,
  };
}

/**
 * Registers a new user account via Supabase Auth and sends an email verification link.
 */
export async function signUpAction({
  fullName,
  email,
  password,
  confirmPassword,
  nextPath,
}: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  nextPath?: string;
}): Promise<AuthActionResult> {
  const parsed = signUpSchema.safeParse({
    fullName,
    email,
    password,
    confirmPassword,
  });

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Invalid registration details.',
    };
  }

  const env = getPublicEnv();
  const safeNext = sanitizeRedirectPath({ nextPath, fallback: '/dashboard' });
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=${encodeURIComponent(safeNext)}`,
      data: {
        full_name: parsed.data.fullName,
      },
    },
  });

  if (error) {
    return {
      success: false,
      message: error.message,
    };
  }

  if (data.session) {
    return {
      success: true,
      redirectTo: safeNext,
    };
  }

  return {
    success: true,
    message:
      'Account created. Check your inbox and verify your email address before signing in.',
  };
}

/**
 * Sends a password reset email through Supabase Auth.
 */
export async function forgotPasswordAction({
  email,
}: {
  email: string;
}): Promise<AuthActionResult> {
  const parsed = forgotPasswordSchema.safeParse({ email });

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Enter a valid email address.',
    };
  }

  const env = getPublicEnv();
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`,
    },
  );

  if (error) {
    return {
      success: false,
      message: error.message,
    };
  }

  return {
    success: true,
    message:
      'If an account exists for that email, a password reset link has been sent.',
  };
}

/**
 * Updates the authenticated user's password after following a recovery link.
 */
export async function resetPasswordAction({
  password,
  confirmPassword,
}: {
  password: string;
  confirmPassword: string;
}): Promise<AuthActionResult> {
  const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Invalid password.',
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      message: 'Your reset session has expired. Please request a new link.',
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      success: false,
      message: error.message,
    };
  }

  return {
    success: true,
    redirectTo: '/dashboard',
  };
}

/**
 * Signs the current user out and redirects to the login page.
 */
export async function logoutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}
