import { z } from 'zod';

export const DURATION_UNITS = ['days', 'weeks', 'months', 'years'] as const;

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const membershipPlanSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Plan name must be at least 2 characters')
    .max(100, 'Plan name is too long'),
  description: z.string().trim().max(500).optional().or(z.literal('')),
  duration: z
    .number()
    .int('Duration must be a whole number')
    .min(1, 'Duration must be at least 1')
    .max(120, 'Duration is too large'),
  durationUnit: z.enum(DURATION_UNITS),
  price: z
    .number()
    .min(0, 'Price cannot be negative')
    .max(10000000, 'Price is too high'),
  currency: z
    .string()
    .trim()
    .length(3, 'Use a 3-letter currency code')
    .transform((val) => val.toUpperCase()),
  features: z.array(z.string().trim().min(1)).max(20).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const updateMembershipPlanSchema = membershipPlanSchema.partial();

export const createTrialSchema = z
  .object({
    memberId: z.string().uuid('Select a valid member').optional(),
    newMember: z
      .object({
        fullName: z
          .string()
          .trim()
          .min(2, 'Full name must be at least 2 characters')
          .max(100, 'Full name is too long'),
        phone: z
          .string()
          .trim()
          .min(6, 'Enter a valid phone number')
          .max(20, 'Phone number is too long'),
        email: z
          .string()
          .trim()
          .email('Enter a valid email address')
          .optional()
          .or(z.literal('')),
      })
      .optional(),
    startDate: z
      .string()
      .trim()
      .regex(isoDateRegex, 'Use YYYY-MM-DD date format'),
    durationDays: z
      .number()
      .int()
      .min(1, 'Trial duration must be at least 1 day')
      .max(90, 'Trial duration cannot exceed 90 days'),
    notes: z.string().trim().max(500).optional().or(z.literal('')),
  })
  .refine((val) => Boolean(val.memberId || val.newMember), {
    message: 'Select an existing member or enter new member details.',
  });

export const updateTrialSchema = z.object({
  action: z.enum(['extend', 'cancel']),
  newEndDate: z
    .string()
    .trim()
    .regex(isoDateRegex, 'Use YYYY-MM-DD date format')
    .optional(),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export const assignMembershipSchema = z.object({
  memberId: z.string().uuid('Select a valid member'),
  planId: z.string().uuid('Select a valid membership plan').optional(),
  customPlanName: z.string().trim().min(2).max(100).optional(),
  customDuration: z.number().int().min(1).max(120).optional(),
  customDurationUnit: z.enum(DURATION_UNITS).optional(),
  customPrice: z.number().min(0).max(10000000).optional(),
  startDate: z
    .string()
    .trim()
    .regex(isoDateRegex, 'Use YYYY-MM-DD date format'),
  activationMode: z
    .enum(['offline_paid', 'online_pending'])
    .default('offline_paid'),
});

export const renewMembershipSchema = z.object({
  planId: z.string().uuid('Select a valid membership plan').optional(),
  customDuration: z.number().int().min(1).max(120).optional(),
  customDurationUnit: z.enum(DURATION_UNITS).optional(),
  customPrice: z.number().min(0).max(10000000).optional(),
  startDate: z
    .string()
    .trim()
    .regex(isoDateRegex, 'Use YYYY-MM-DD date format')
    .optional(),
  activationMode: z
    .enum(['offline_paid', 'online_pending'])
    .default('offline_paid'),
});

export const convertTrialSchema = z.object({
  planId: z.string().uuid('Select a valid membership plan'),
  startDate: z
    .string()
    .trim()
    .regex(isoDateRegex, 'Use YYYY-MM-DD date format'),
  activationMode: z
    .enum(['offline_paid', 'online_pending'])
    .default('offline_paid'),
});

export type MembershipPlanInput = z.infer<typeof membershipPlanSchema>;
export type CreateTrialInput = z.infer<typeof createTrialSchema>;
export type AssignMembershipInput = z.infer<typeof assignMembershipSchema>;
export type RenewMembershipInput = z.infer<typeof renewMembershipSchema>;
export type ConvertTrialInput = z.infer<typeof convertTrialSchema>;
