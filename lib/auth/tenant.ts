import * as React from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { assertPermission } from '@/lib/auth/permissions';
import type { GymRow } from '@/models/database';
import type {
  ActiveTenantContext,
  BusinessHours,
  GymPermission,
  GymSummary,
} from '@/models/tenant';

export const ACTIVE_GYM_COOKIE = 'gymos_active_gym_id';

const requestCache: <T extends (...args: never[]) => unknown>(fn: T) => T =
  typeof (React as unknown as { cache?: unknown }).cache === 'function'
    ? ((React as unknown as { cache: <T extends (...args: never[]) => unknown>(fn: T) => T }).cache)
    : ((fn) => fn);

type VerifiedIdentity = {
  id: string;
  email: string;
  fullName: string | null;
};

const getVerifiedIdentity = requestCache(
  async (): Promise<VerifiedIdentity | null> => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;

    if (error || !claims?.sub) {
      return null;
    }

    const meta = claims.user_metadata as Record<string, unknown> | undefined;
    const fullName =
      meta && typeof meta.full_name === 'string' ? meta.full_name : null;

    return {
      id: claims.sub,
      email: typeof claims.email === 'string' ? claims.email : '',
      fullName,
    };
  },
);

function parseBusinessHours({ raw }: { raw: unknown }): BusinessHours {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const record = raw as Record<string, unknown>;
    return {
      weekdays:
        typeof record.weekdays === 'string' && record.weekdays.trim()
          ? record.weekdays
          : '6:00 AM - 10:00 PM',
      weekends:
        typeof record.weekends === 'string' && record.weekends.trim()
          ? record.weekends
          : '7:00 AM - 8:00 PM',
    };
  }

  return {
    weekdays: '6:00 AM - 10:00 PM',
    weekends: '7:00 AM - 8:00 PM',
  };
}

function mapGymSummary({
  gym,
  role,
  permissions,
}: {
  gym: GymRow;
  role: GymSummary['role'];
  permissions: string[] | null;
}): GymSummary {
  return {
    id: gym.id,
    name: gym.name,
    email: gym.email,
    phone: gym.phone,
    address: gym.address,
    city: gym.city,
    state: gym.state,
    country: gym.country,
    currency: gym.currency,
    timezone: gym.timezone,
    businessHours: parseBusinessHours({ raw: gym.business_hours }),
    role,
    customPermissions: permissions,
  };
}

/**
 * Resolves and caches (per request) the signed-in user's active gym workspace and memberships.
 */
export const getActiveTenantContext = requestCache(
  async (): Promise<ActiveTenantContext | null> => {
    const identity = await getVerifiedIdentity();
    if (!identity) {
      return null;
    }

    const supabase = await createSupabaseServerClient();
    const [{ data: profile }, { data: memberships }] = await Promise.all([
      supabase
        .from('profiles')
        .select('full_name, email')
        .eq('id', identity.id)
        .maybeSingle(),
      supabase
        .from('gym_members')
        .select('role, permissions, status, gyms (*)')
        .eq('user_id', identity.id)
        .eq('status', 'active')
        .order('created_at', { ascending: true }),
    ]);

    const gyms: GymSummary[] = [];

    for (const membership of memberships ?? []) {
      const joinedGym = Array.isArray(membership.gyms)
        ? membership.gyms[0]
        : membership.gyms;

      if (joinedGym) {
        gyms.push(
          mapGymSummary({
            gym: joinedGym,
            role: membership.role,
            permissions: membership.permissions,
          }),
        );
      }
    }

    if (gyms.length === 0) {
      return null;
    }

    const cookieStore = await cookies();
    const requestedGymId = cookieStore.get(ACTIVE_GYM_COOKIE)?.value;
    const activeGym =
      gyms.find((gym) => gym.id === requestedGymId) ?? gyms[0];

    return {
      user: {
        id: identity.id,
        email: profile?.email ?? identity.email,
        fullName: profile?.full_name ?? identity.fullName,
      },
      activeGym,
      gyms,
    };
  },
);

/**
 * Ensures an authenticated user with an active gym workspace, redirecting otherwise.
 */
export async function requireTenantContext({
  redirectPath = '/dashboard',
}: {
  redirectPath?: string;
} = {}): Promise<ActiveTenantContext> {
  const context = await getActiveTenantContext();

  if (context) {
    return context;
  }

  const identity = await getVerifiedIdentity();
  if (!identity) {
    redirect(`/login?next=${encodeURIComponent(redirectPath)}`);
  }

  redirect('/onboarding');
}

/**
 * Server-action guard verifying authentication, active gym membership, and required RBAC permission.
 */
export async function requireActionTenantContext({
  requiredPermission,
}: {
  requiredPermission?: GymPermission;
} = {}): Promise<ActiveTenantContext> {
  const context = await getActiveTenantContext();

  if (!context) {
    throw new Error('Active gym workspace required.');
  }

  if (requiredPermission) {
    assertPermission({
      role: context.activeGym.role,
      permission: requiredPermission,
      customPermissions: context.activeGym.customPermissions,
    });
  }

  return context;
}

/**
 * Persists the user's selected active gym cookie after verifying membership.
 */
export async function setActiveGymCookie({
  gymId,
}: {
  gymId: string;
}): Promise<boolean> {
  const identity = await getVerifiedIdentity();
  if (!identity) {
    return false;
  }

  const supabase = await createSupabaseServerClient();
  const { data: membership } = await supabase
    .from('gym_members')
    .select('id')
    .eq('gym_id', gymId)
    .eq('user_id', identity.id)
    .eq('status', 'active')
    .maybeSingle();

  if (!membership) {
    return false;
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_GYM_COOKIE, gymId, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 30,
  });

  return true;
}
