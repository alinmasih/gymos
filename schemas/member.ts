import { z } from 'zod';
import { normalizeEmail, normalizePhone } from '@/lib/members/normalize';

export const MEMBER_STATUS_VALUES = [
  'active',
  'trial',
  'expired',
  'inactive',
  'suspended',
] as const;

export const MEMBER_GENDER_VALUES = [
  'male',
  'female',
  'other',
  'prefer_not_to_say',
] as const;

const optionalDateString = z
  .string()
  .trim()
  .optional()
  .or(z.literal(''))
  .refine(
    (value) => {
      if (!value) {
        return true;
      }
      return /^\d{4}-\d{2}-\d{2}$/.test(value);
    },
    { message: 'Use YYYY-MM-DD date format' },
  );

export const memberFormSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name is too long'),
  phone: z
    .string()
    .trim()
    .refine(
      (value) => normalizePhone({ phone: value }) !== null,
      'Enter a valid 10-digit Indian mobile number (+91)',
    ),
  email: z
    .string()
    .trim()
    .optional()
    .or(z.literal(''))
    .refine(
      (value) => {
        if (!value) {
          return true;
        }
        return z.string().email().safeParse(value).success;
      },
      { message: 'Enter a valid email address' },
    ),
  dateOfBirth: optionalDateString,
  gender: z.enum(MEMBER_GENDER_VALUES).optional().or(z.literal('')),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  emergencyContact: z.string().trim().max(120).optional().or(z.literal('')),
  photoUrl: z
    .string()
    .trim()
    .optional()
    .or(z.literal(''))
    .refine(
      (value) => {
        if (!value) {
          return true;
        }
        return z.string().url().safeParse(value).success;
      },
      { message: 'Enter a valid photo URL' },
    ),
  joiningDate: optionalDateString,
});

export const updateMemberSchema = memberFormSchema.partial().extend({
  status: z.enum(MEMBER_STATUS_VALUES).optional(),
});

export const memberListQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum([...MEMBER_STATUS_VALUES, 'all'] as const).optional(),
  dateFrom: optionalDateString,
  dateTo: optionalDateString,
  sortBy: z
    .enum(['created_at', 'joining_date', 'full_name', 'status'])
    .optional()
    .default('created_at'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export function buildMemberWritePayload({
  input,
}: {
  input: z.infer<typeof memberFormSchema>;
}) {
  const normalizedPhone = normalizePhone({ phone: input.phone });
  const normalizedEmail = normalizeEmail({ email: input.email });

  const resolvedPhone = normalizedPhone ?? input.phone.trim();

  return {
    full_name: input.fullName.trim(),
    phone: resolvedPhone,
    phone_normalized: normalizedPhone,
    email: normalizedEmail,
    date_of_birth: input.dateOfBirth?.trim() || null,
    gender: input.gender ? input.gender : null,
    address: input.address?.trim() || null,
    emergency_contact: input.emergencyContact?.trim() || null,
    photo_url: input.photoUrl?.trim() || null,
    joining_date:
      input.joiningDate?.trim() || new Date().toISOString().slice(0, 10),
  };
}

export type MemberFormInput = z.infer<typeof memberFormSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
export type MemberListQuery = z.infer<typeof memberListQuerySchema>;
