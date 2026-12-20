import Link from 'next/link';
import { DumbbellIcon, ShieldCheckIcon } from 'lucide-react';
import { genPageMetadata } from '@/app/seo';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { AcceptInviteButton } from '@/components/staff/AcceptInviteButton';
import { ThemeSwitch } from '@/components/shared/ThemeSwitch';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/shared/ui/card';

export const metadata = genPageMetadata({
  title: 'Staff Invitation',
  description: 'Accept your invitation to join a GymOS workspace.',
});

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const supabase = await createSupabaseServerClient();

  const [{ data: previewRows }, { data: authData }] = await Promise.all([
    supabase.rpc('preview_staff_invitation', { p_token: token }),
    supabase.auth.getUser(),
  ]);

  const preview = previewRows?.[0] ?? null;
  const user = authData.user;
  const nextUrl = encodeURIComponent(`/invite/${token}`);

  return (
    <div className="min-h-screen w-full flex flex-col bg-gray-50 dark:bg-gray-950">
      <header className="w-full border-b border-gray-200 dark:border-gray-800 bg-white/80 dark:bg-gray-950/80 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-bold text-lg">
            <span className="h-8 w-8 rounded-lg bg-primary-500 text-gray-950 flex items-center justify-center">
              <DumbbellIcon className="h-4 w-4" />
            </span>
            <span>GymOS</span>
          </Link>
          <ThemeSwitch />
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md border-gray-200 dark:border-gray-800 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheckIcon className="w-5 h-5 text-primary-500" />
              GymOS Staff Invitation
            </CardTitle>
            <CardDescription>
              {preview
                ? `You have been invited to join ${preview.gym_name}.`
                : 'Invitation link status'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {!preview ? (
              <p className="text-gray-600 dark:text-gray-400">
                This invitation link is invalid or could not be found.
              </p>
            ) : preview.status !== 'pending' ? (
              <div className="space-y-3">
                <p className="text-gray-600 dark:text-gray-400">
                  This invitation is currently{' '}
                  <Badge variant="outline">{preview.status}</Badge>.
                </p>
                <Button asChild className="w-full">
                  <Link href="/dashboard">Go to Dashboard</Link>
                </Button>
              </div>
            ) : (
              <>
                <div className="rounded-lg border border-gray-200 dark:border-gray-800 p-4 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Gym</span>
                    <span className="font-medium">{preview.gym_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Invited Email</span>
                    <span className="font-medium">{preview.invited_email}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Assigned Role</span>
                    <Badge variant="secondary" className="capitalize">
                      {preview.role}
                    </Badge>
                  </div>
                </div>

                {!user ? (
                  <div className="space-y-2">
                    <p className="text-xs text-gray-500">
                      Sign in or register using{' '}
                      <strong>{preview.invited_email}</strong> to accept this
                      invitation.
                    </p>
                    <div className="flex gap-2">
                      <Button asChild className="flex-1">
                        <Link href={`/login?next=${nextUrl}`}>Sign in</Link>
                      </Button>
                      <Button asChild variant="outline" className="flex-1">
                        <Link href={`/signup?next=${nextUrl}`}>
                          Create Account
                        </Link>
                      </Button>
                    </div>
                  </div>
                ) : user.email?.toLowerCase() !==
                  preview.invited_email.toLowerCase() ? (
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    You are currently signed in as <strong>{user.email}</strong>
                    . Please sign out and sign in with{' '}
                    <strong>{preview.invited_email}</strong> to accept.
                  </p>
                ) : (
                  <AcceptInviteButton token={token} />
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
