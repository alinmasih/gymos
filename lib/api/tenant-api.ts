import { NextResponse } from 'next/server';
import { getActiveTenantContext } from '@/lib/auth/tenant';
import { hasPermission } from '@/lib/auth/permissions';
import type { ActiveTenantContext, GymPermission } from '@/models/tenant';

export function jsonError({
  message,
  status,
  details,
}: {
  message: string;
  status: number;
  details?: unknown;
}) {
  return NextResponse.json(
    details !== undefined ? { error: message, details } : { error: message },
    { status },
  );
}

/**
 * Resolves and authorizes the active tenant context for API Route Handlers.
 * Returns either { context } or a ready-to-return 401/403 NextResponse.
 */
export async function authorizeApiTenant({
  requiredPermission,
}: {
  requiredPermission?: GymPermission;
} = {}): Promise<
  | { context: ActiveTenantContext; errorResponse?: never }
  | { context?: never; errorResponse: NextResponse }
> {
  const context = await getActiveTenantContext();

  if (!context) {
    return {
      errorResponse: jsonError({
        message: 'Authentication and active gym workspace required.',
        status: 401,
      }),
    };
  }

  if (
    requiredPermission &&
    !hasPermission({
      role: context.activeGym.role,
      permission: requiredPermission,
      customPermissions: context.activeGym.customPermissions,
    })
  ) {
    return {
      errorResponse: jsonError({
        message: `Insufficient permissions: requires ${requiredPermission}.`,
        status: 403,
      }),
    };
  }

  return { context };
}
