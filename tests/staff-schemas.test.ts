import { describe, expect, it } from 'vitest';
import { inviteStaffSchema, updateStaffMemberSchema } from '@/schemas/staff';

describe('staff Zod schemas', () => {
  it('validates and normalizes staff invitation input', () => {
    const valid = inviteStaffSchema.safeParse({
      email: '  FrontDesk@GymOS.in ',
      role: 'receptionist',
      permissions: ['members:view', 'members:create'],
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe('frontdesk@gymos.in');
    }

    expect(
      inviteStaffSchema.safeParse({
        email: 'owner@gymos.in',
        role: 'owner',
      }).success,
    ).toBe(false);
  });

  it('validates staff role/permission/status updates and rejects unknown permissions', () => {
    expect(
      updateStaffMemberSchema.safeParse({
        role: 'manager',
        permissions: ['members:view', 'plans:manage'],
        status: 'active',
      }).success,
    ).toBe(true);

    expect(
      updateStaffMemberSchema.safeParse({
        permissions: ['nonexistent:perm'],
      }).success,
    ).toBe(false);
  });
});
