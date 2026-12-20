import { z } from 'zod';
import { INDIA_STATES_AND_UTS } from '@/lib/constants/india';
import { normalizePhone } from '@/lib/members/normalize';

export const gymProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Gym name must be at least 2 characters')
    .max(120, 'Gym name must be at most 120 characters'),
  email: z.string().trim().email('Enter a valid contact email'),
  phone: z
    .string()
    .trim()
    .refine(
      (value) => normalizePhone({ phone: value }) !== null,
      'Enter a valid 10-digit Indian mobile number (+91)',
    )
    .transform((value) => normalizePhone({ phone: value }) ?? value),
  address: z
    .string()
    .trim()
    .min(4, 'Enter the gym street address')
    .max(240, 'Address is too long'),
  city: z.string().trim().min(2, 'City is required').max(80),
  state: z
    .string()
    .trim()
    .refine(
      (value) =>
        (INDIA_STATES_AND_UTS as readonly string[]).includes(value),
      'Select a valid Indian state or union territory',
    ),
  country: z.string().trim().min(2, 'Country is required').max(80),
  currency: z
    .string()
    .trim()
    .length(3, 'Use a 3-letter currency code (e.g. INR)')
    .transform((val) => val.toUpperCase()),
  timezone: z.string().trim().min(2, 'Timezone is required').max(80),
  weekdaysHours: z
    .string()
    .trim()
    .min(3, 'Enter weekday business hours')
    .max(80),
  weekendsHours: z
    .string()
    .trim()
    .min(3, 'Enter weekend business hours')
    .max(80),
});

export const gymOperationsSettingsSchema = z.object({
  trialDefaultDays: z
    .number()
    .int()
    .min(1, 'Minimum 1 day')
    .max(60, 'Maximum 60 days'),
  receiptPrefix: z
    .string()
    .trim()
    .min(2, 'Prefix must be 2–10 characters')
    .max(10, 'Prefix must be 2–10 characters')
    .regex(/^[A-Za-z0-9-]+$/, 'Use letters, numbers, or hyphens only')
    .transform((val) => val.toUpperCase()),
  renewalReminderDays: z
    .number()
    .int()
    .min(1, 'Minimum 1 day')
    .max(30, 'Maximum 30 days'),
});

export const gymSettingsUpdateSchema = gymProfileSchema.merge(
  gymOperationsSettingsSchema,
);

export type GymProfileInput = z.infer<typeof gymProfileSchema>;
export type GymOperationsSettingsInput = z.infer<
  typeof gymOperationsSettingsSchema
>;
export type GymSettingsUpdateInput = z.infer<typeof gymSettingsUpdateSchema>;
