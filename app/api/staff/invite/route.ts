import crypto from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { getPublicEnv } from '@/lib/env';
import { recordAuditLog } from '@/lib/audit';
import { checkRateLimit, rateLimitResponse } from '@/lib/security/rate-limit';
import { inviteStaffSchema } from '@/schemas/staff';

/**
 * POST /api/staff/invite — Creates a staff invitation token and shareable /invite/:token link.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeApiTenant({ requiredPermission: 'staff:manage' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const rateLimit = await checkRateLimit({
    key: `staff:invite:${auth.context.activeGym.id}`,
    limit: 20,
    windowSeconds: 60,
  });
  if (!rateLimit.allowed) {
    return rateLimitResponse({ result: rateLimit });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = inviteStaffSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid invitation payload.',
      status: 400,
    });
  }

  const supabase = await createSupabaseServerClient();
  const gymId = auth.context.activeGym.id;

  // Check if user is already an active member of this gym
  const { data: existingMembers } = await supabase
    .from('gym_members')
    .select('id, status, profiles (email)')
    .eq('gym_id', gymId);

  const alreadyActive = (existingMembers ?? []).some((gm) => {
    if (gm.status !== 'active') {
      return false;
    }
    const prof = Array.isArray(gm.profiles) ? gm.profiles[0] : gm.profiles;
    return prof?.email?.trim().toLowerCase() === parsed.data.email;
  });

  if (alreadyActive) {
    return jsonError({
      message: 'This email is already an active staff member in this gym.',
      status: 409,
    });
  }

  // Check duplicate pending invite
  const { data: existingInvites } = await supabase
    .from('staff_invitations')
    .select('id, email')
    .eq('gym_id', gymId)
    .eq('status', 'pending');

  const hasPending = (existingInvites ?? []).some(
    (inv) => inv.email.trim().toLowerCase() === parsed.data.email,
  );

  if (hasPending) {
    return jsonError({
      message: 'A pending invitation already exists for this email.',
      status: 409,
    });
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data: invitation, error } = await supabase
    .from('staff_invitations')
    .insert({
      gym_id: gymId,
      email: parsed.data.email,
      role: parsed.data.role,
      permissions: parsed.data.permissions ?? null,
      invitation_token: token,
      status: 'pending',
      invited_by: auth.context.user.id,
      expires_at: expiresAt,
    })
    .select('*')
    .single();

  if (error || !invitation) {
    return jsonError({
      message: error?.message ?? 'Failed to create staff invitation.',
      status: 500,
    });
  }

  await recordAuditLog({
    gymId,
    userId: auth.context.user.id,
    action: 'staff.invited',
    entityType: 'staff_invitation',
    entityId: invitation.id,
    metadata: {
      email: invitation.email,
      role: invitation.role,
    },
  });

  const publicEnv = getPublicEnv();
  const inviteUrl = `${publicEnv.NEXT_PUBLIC_APP_URL}/invite/${invitation.invitation_token}`;

  return NextResponse.json(
    {
      invitation,
      inviteUrl,
    },
    { status: 201 },
  );
}
