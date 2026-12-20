import { describe, expect, it } from 'vitest';
import {
  assertPermission,
  getEffectivePermissions,
  hasPermission,
} from '@/lib/auth/permissions';

describe('RBAC permissions', () => {
  it('grants all permissions to owners even if customPermissions is set', () => {
    expect(
      hasPermission({
        role: 'owner',
        permission: 'staff:manage',
        customPermissions: [],
      }),
    ).toBe(true);
    expect(
      getEffectivePermissions({ role: 'owner', customPermissions: [] }),
    ).toContain('settings:manage');
  });

  it('grants operational permissions to managers but restricts staff:manage', () => {
    expect(
      hasPermission({ role: 'manager', permission: 'settings:manage' }),
    ).toBe(true);
    expect(
      hasPermission({ role: 'manager', permission: 'staff:manage' }),
    ).toBe(false);
  });

  it('restricts receptionists from settings, plans, and staff management', () => {
    expect(
      hasPermission({ role: 'receptionist', permission: 'members:create' }),
    ).toBe(true);
    expect(
      hasPermission({ role: 'receptionist', permission: 'payments:initiate' }),
    ).toBe(true);
    expect(
      hasPermission({ role: 'receptionist', permission: 'settings:manage' }),
    ).toBe(false);
    expect(
      hasPermission({ role: 'receptionist', permission: 'plans:manage' }),
    ).toBe(false);
    expect(
      hasPermission({ role: 'receptionist', permission: 'staff:manage' }),
    ).toBe(false);
  });

  it('honors custom permission overrides for non-owners', () => {
    expect(
      hasPermission({
        role: 'receptionist',
        permission: 'payments:view_reports',
        customPermissions: ['members:view', 'payments:view_reports'],
      }),
    ).toBe(true);
    expect(
      hasPermission({
        role: 'manager',
        permission: 'settings:manage',
        customPermissions: ['members:view'],
      }),
    ).toBe(false);
  });

  it('throws on assertPermission when unauthorized', () => {
    expect(() =>
      assertPermission({
        role: 'receptionist',
        permission: 'settings:manage',
      }),
    ).toThrow(/Insufficient permissions/);
  });
});
