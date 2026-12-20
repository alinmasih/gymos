'use server';

import { createSupabaseServerClient } from '@/lib/supabase/server';
import { setActiveGymCookie } from '@/lib/auth/tenant';
import { gymProfileSchema, type GymProfileInput } from '@/schemas/gym';

export interface OnboardingActionResult {
  success: boolean;
  message?: string;
  gymId?: string;
}

/**
 * Atomically creates a new gym workspace, assigns the current user as owner, and activates it.
 */
export async function createGymWorkspaceAction(
  input: GymProfileInput,
): Promise<OnboardingActionResult> {
  const parsed = gymProfileSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? 'Please check the gym details.',
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      message: 'Authentication required. Please sign in again.',
    };
  }

  const { data: gymId, error } = await supabase.rpc('create_gym_workspace', {
    p_name: parsed.data.name,
    p_email: parsed.data.email,
    p_phone: parsed.data.phone,
    p_address: parsed.data.address,
    p_city: parsed.data.city,
    p_state: parsed.data.state,
    p_country: parsed.data.country,
    p_currency: parsed.data.currency,
    p_timezone: parsed.data.timezone,
    p_business_hours: {
      weekdays: parsed.data.weekdaysHours,
      weekends: parsed.data.weekendsHours,
    },
  });

  if (error || !gymId) {
    return {
      success: false,
      message: error?.message ?? 'Unable to create gym workspace.',
    };
  }

  await setActiveGymCookie({ gymId });

  return {
    success: true,
    gymId,
  };
}
