import { genPageMetadata } from '@/app/seo';
import { LoginForm } from '@/components/auth/LoginForm';
import { sanitizeRedirectPath } from '@/lib/auth/redirects';

export const metadata = genPageMetadata({
  title: 'Sign In',
  description: 'Sign in to your GymOS workspace.',
});

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  auth_callback_failed:
    'Authentication could not be verified. Please sign in again.',
  missing_auth_code: 'Invalid authentication callback link. Please try again.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawNext = typeof params.next === 'string' ? params.next : undefined;
  const rawError = typeof params.error === 'string' ? params.error : undefined;

  const safeNext = sanitizeRedirectPath({
    nextPath: rawNext,
    fallback: '/dashboard',
  });
  const initialError = rawError ? AUTH_ERROR_MESSAGES[rawError] : undefined;

  return <LoginForm nextPath={safeNext} initialError={initialError} />;
}
