'use server';

import { revalidatePath } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireActionTenantContext } from '@/lib/auth/tenant';
import { recordAuditLog } from '@/lib/audit';
import {
  gymSettingsUpdateSchema,
  type GymSettingsUpdateInput,
} from '@/schemas/gym';

export interface GymSettingsActionResult {
  success: boolean;
  message: string;
}

/**
 * Updates the active gym profile and operational settings after enforcing RBAC permissions.
 */
export async function updateGymSettingsAction(
  input: GymSettingsUpdateInput,
): Promise<GymSettingsActionResult> {
  const parsed = gymSettingsUpdateSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? 'Invalid gym settings provided.',
    };
  }

  let context;
  try {
    context = await requireActionTenantContext({
      requiredPermission: 'settings:manage',
    });
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : 'You do not have permission to update gym settings.',
    };
  }

  const supabase = await createSupabaseServerClient();

  const { error: gymError } = await supabase
    .from('gyms')
    .update({
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone,
      address: parsed.data.address,
      city: parsed.data.city,
      state: parsed.data.state,
      country: parsed.data.country,
      currency: parsed.data.currency,
      timezone: parsed.data.timezone,
      business_hours: {
        weekdays: parsed.data.weekdaysHours,
        weekends: parsed.data.weekendsHours,
      },
    })
    .eq('id', context.activeGym.id);

  if (gymError) {
    return {
      success: false,
      message: gymError.message,
    };
  }

  const { error: settingsError } = await supabase.from('gym_settings').upsert(
    {
      gym_id: context.activeGym.id,
      setting_key: 'operations',
      setting_value: {
        trial_default_days: parsed.data.trialDefaultDays,
        receipt_prefix: parsed.data.receiptPrefix,
        renewal_reminder_days: parsed.data.renewalReminderDays,
      },
    },
    { onConflict: 'gym_id,setting_key' },
  );

  if (settingsError) {
    return {
      success: false,
      message: settingsError.message,
    };
  }

  await recordAuditLog({
    gymId: context.activeGym.id,
    userId: context.user.id,
    action: 'gym.settings_updated',
    entityType: 'gym',
    entityId: context.activeGym.id,
    metadata: {
      name: parsed.data.name,
      currency: parsed.data.currency,
      timezone: parsed.data.timezone,
    },
  });

  revalidatePath('/settings');
  revalidatePath('/dashboard');

  return {
    success: true,
    message: 'Gym settings updated.',
  };
}
