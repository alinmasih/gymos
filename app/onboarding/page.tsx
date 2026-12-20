import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DumbbellIcon } from 'lucide-react';
import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getActiveTenantContext } from '@/lib/auth/tenant';
import { logoutAction } from '@/app/(auth)/actions';
import { GymOnboardingForm } from '@/components/onboarding/GymOnboardingForm';
import { ThemeSwitch } from '@/components/shared/ThemeSwitch';
import { Button } from '@/components/shared/ui/button';

export const metadata = genPageMetadata({
  title: 'Gym Onboarding',
  description: 'Create your GymOS workspace.',
});

export default async function OnboardingPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/onboarding');
  }

  const tenantContext = await getActiveTenantContext();

  return (
    <div className="min-h-screen w-full flex flex-col bg-gray-50 dark:bg-gray-950">
      <header className="w-full border-b border-gray-200 dark:border-gray-800 bg-white/80 dark:bg-gray-950/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link
            href={tenantContext ? '/dashboard' : '/'}
            className="flex items-center gap-2 font-bold text-lg text-gray-900 dark:text-gray-50"
          >
            <span className="h-8 w-8 rounded-lg bg-primary-500 text-gray-950 flex items-center justify-center">
              <DumbbellIcon className="h-4 w-4" />
            </span>
            <span>GymOS</span>
          </Link>

          <div className="flex items-center gap-3">
            {tenantContext ? (
              <Button variant="outline" size="sm" asChild>
                <Link href="/dashboard">Back to dashboard</Link>
              </Button>
            ) : null}
            <ThemeSwitch />
            <form action={logoutAction}>
              <Button type="submit" variant="ghost" size="sm">
                Sign out
              </Button>
            </form>
          </div>
        </div>
      </header>

      <div className="flex-1 w-full flex items-center justify-center px-4 py-10">
        <GymOnboardingForm defaultEmail={user.email ?? ''} />
      </div>
    </div>
  );
}
