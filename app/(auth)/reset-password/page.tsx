import { redirect } from 'next/navigation';
import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';

export const metadata = genPageMetadata({
  title: 'Reset Password',
  description: 'Set a new password for your GymOS account.',
});

export default async function ResetPasswordPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/forgot-password');
  }

  return <ResetPasswordForm />;
}
