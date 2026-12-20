import type { GymPermission, GymRole } from '@/models/tenant';

export const ALL_GYM_PERMISSIONS: readonly GymPermission[] = [
  'members:view',
  'members:create',
  'members:edit',
  'trials:manage',
  'plans:manage',
  'memberships:create',
  'payments:initiate',
  'payments:view_reports',
  'staff:manage',
  'settings:manage',
  'integrations:manage',
] as const;

export const ROLE_PERMISSIONS: Record<GymRole, readonly GymPermission[]> = {
  owner: ALL_GYM_PERMISSIONS,
  manager: [
    'members:view',
    'members:create',
    'members:edit',
    'trials:manage',
    'plans:manage',
    'memberships:create',
    'payments:initiate',
    'payments:view_reports',
    'settings:manage',
    'integrations:manage',
  ],
  receptionist: [
    'members:view',
    'members:create',
    'members:edit',
    'trials:manage',
    'memberships:create',
    'payments:initiate',
  ],
};

/**
 * Resolves the effective permission list for a gym member, honoring custom overrides for non-owners.
 */
export function getEffectivePermissions({
  role,
  customPermissions,
}: {
  role: GymRole;
  customPermissions?: string[] | null;
}): readonly string[] {
  if (role === 'owner') {
    return ALL_GYM_PERMISSIONS;
  }

  if (Array.isArray(customPermissions)) {
    return customPermissions;
  }

  return ROLE_PERMISSIONS[role];
}

/**
 * Returns true if the gym member's role or custom overrides grant the requested permission.
 */
export function hasPermission({
  role,
  permission,
  customPermissions,
}: {
  role: GymRole;
  permission: GymPermission;
  customPermissions?: string[] | null;
}): boolean {
  const effective = getEffectivePermissions({ role, customPermissions });
  return effective.includes(permission);
}

/**
 * Throws an authorization error when the gym member lacks the required permission.
 */
export function assertPermission({
  role,
  permission,
  customPermissions,
}: {
  role: GymRole;
  permission: GymPermission;
  customPermissions?: string[] | null;
}): void {
  if (!hasPermission({ role, permission, customPermissions })) {
    throw new Error(`Insufficient permissions: requires ${permission}`);
  }
}
