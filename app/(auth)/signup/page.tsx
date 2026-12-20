import { genPageMetadata } from '@/app/seo';
import { SignUpForm } from '@/components/auth/SignUpForm';
import { sanitizeRedirectPath } from '@/lib/auth/redirects';

export const metadata = genPageMetadata({
  title: 'Create Account',
  description: 'Create your GymOS account and launch your gym workspace.',
});

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawNext = typeof params.next === 'string' ? params.next : undefined;
  const safeNext = sanitizeRedirectPath({
    nextPath: rawNext,
    fallback: '/dashboard',
  });

  return <SignUpForm nextPath={safeNext} />;
}
