'use server';

import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { setActiveGymCookie } from '@/lib/auth/tenant';

/**
 * Accepts a staff invitation token for the authenticated user and switches to the invited gym.
 */
export async function acceptStaffInvitationAction({
  token,
}: {
  token: string;
}): Promise<{ success: boolean; message?: string }> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
  }

  const { data: gymId, error } = await supabase.rpc('accept_staff_invitation', {
    p_token: token,
  });

  if (error || !gymId) {
    return {
      success: false,
      message: error?.message ?? 'Unable to accept invitation.',
    };
  }

  await setActiveGymCookie({ gymId });
  redirect('/dashboard');
}
