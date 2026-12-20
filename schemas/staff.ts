import { z } from 'zod';
import { ALL_GYM_PERMISSIONS } from '@/lib/auth/permissions';

const permissionEnum = z.enum(
  ALL_GYM_PERMISSIONS as unknown as [
    (typeof ALL_GYM_PERMISSIONS)[number],
    ...(typeof ALL_GYM_PERMISSIONS)[number][],
  ],
);

export const inviteStaffSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .transform((val) => val.toLowerCase()),
  role: z.enum(['manager', 'receptionist']),
  permissions: z.array(permissionEnum).nullable().optional(),
});

export const updateStaffMemberSchema = z.object({
  role: z.enum(['owner', 'manager', 'receptionist']).optional(),
  permissions: z.array(permissionEnum).nullable().optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export type InviteStaffInput = z.infer<typeof inviteStaffSchema>;
export type UpdateStaffMemberInput = z.infer<typeof updateStaffMemberSchema>;
