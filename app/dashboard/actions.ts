'use server';

import { revalidatePath } from 'next/cache';
import { setActiveGymCookie } from '@/lib/auth/tenant';

/**
 * Switches the user's active gym workspace cookie after verifying active membership.
 */
export async function switchWorkspaceAction({
  gymId,
}: {
  gymId: string;
}): Promise<{ success: boolean }> {
  const updated = await setActiveGymCookie({ gymId });

  if (updated) {
    revalidatePath('/dashboard');
    revalidatePath('/settings');
  }

  return { success: updated };
}
