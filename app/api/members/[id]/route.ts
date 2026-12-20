import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';
import { recordAuditLog } from '@/lib/audit';
import { dispatchAutomationEvent } from '@/lib/integrations/n8n';
import { normalizeEmail, normalizePhone } from '@/lib/members/normalize';
import type { MemberUpdate } from '@/models/database';
import { updateMemberSchema } from '@/schemas/member';

const uuidSchema = z.string().uuid();

/**
 * GET /api/members/:id — Retrieves a member profile and member-scoped activity history.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiTenant({ requiredPermission: 'members:view' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError({ message: 'Invalid member ID.', status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const [{ data: member, error }, { data: activity }] = await Promise.all([
    supabase
      .from('members')
      .select('*')
      .eq('id', id)
      .eq('gym_id', auth.context.activeGym.id)
      .maybeSingle(),
    supabase
      .from('audit_logs')
      .select('id, action, metadata, created_at, user_id')
      .eq('gym_id', auth.context.activeGym.id)
      .eq('entity_type', 'member')
      .eq('entity_id', id)
      .order('created_at', { ascending: false })
      .limit(25),
  ]);

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  if (!member) {
    return jsonError({ message: 'Member not found.', status: 404 });
  }

  return NextResponse.json({
    member,
    activity: activity ?? [],
  });
}

/**
 * PATCH /api/members/:id — Updates member profile fields or member status.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiTenant({ requiredPermission: 'members:edit' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return jsonError({ message: 'Invalid member ID.', status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError({ message: 'Invalid JSON request body.', status: 400 });
  }

  const parsed = updateMemberSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError({
      message: parsed.error.issues[0]?.message ?? 'Invalid member update.',
      status: 400,
      details: parsed.error.flatten(),
    });
  }

  const updates: MemberUpdate = {};

  if (parsed.data.fullName !== undefined) {
    updates.full_name = parsed.data.fullName.trim();
  }
  if (parsed.data.phone !== undefined) {
    updates.phone = parsed.data.phone.trim();
    updates.phone_normalized = normalizePhone({ phone: parsed.data.phone });
  }
  if (parsed.data.email !== undefined) {
    updates.email = normalizeEmail({ email: parsed.data.email });
  }
  if (parsed.data.dateOfBirth !== undefined) {
    updates.date_of_birth = parsed.data.dateOfBirth?.trim() || null;
  }
  if (parsed.data.gender !== undefined) {
    updates.gender = parsed.data.gender ? parsed.data.gender : null;
  }
  if (parsed.data.address !== undefined) {
    updates.address = parsed.data.address?.trim() || null;
  }
  if (parsed.data.emergencyContact !== undefined) {
    updates.emergency_contact = parsed.data.emergencyContact?.trim() || null;
  }
  if (parsed.data.photoUrl !== undefined) {
    updates.photo_url = parsed.data.photoUrl?.trim() || null;
  }
  if (parsed.data.joiningDate !== undefined) {
    updates.joining_date =
      parsed.data.joiningDate?.trim() || new Date().toISOString().slice(0, 10);
  }
  if (parsed.data.status !== undefined) {
    updates.status = parsed.data.status;
  }

  if (Object.keys(updates).length === 0) {
    return jsonError({ message: 'No fields provided to update.', status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: updated, error } = await supabase
    .from('members')
    .update(updates)
    .eq('id', id)
    .eq('gym_id', auth.context.activeGym.id)
    .select('*')
    .maybeSingle();

  if (error) {
    return jsonError({ message: error.message, status: 500 });
  }

  if (!updated) {
    return jsonError({ message: 'Member not found.', status: 404 });
  }

  await recordAuditLog({
    gymId: auth.context.activeGym.id,
    userId: auth.context.user.id,
    action:
      parsed.data.status !== undefined
        ? 'member.status_updated'
        : 'member.updated',
    entityType: 'member',
    entityId: updated.id,
    metadata: {
      updated_fields: Object.keys(updates),
      status: updated.status,
    },
  });

  await dispatchAutomationEvent({
    gymId: auth.context.activeGym.id,
    eventType: 'member.updated',
    data: {
      member_id: updated.id,
      member_code: updated.member_code,
      full_name: updated.full_name,
      status: updated.status,
      updated_fields: Object.keys(updates),
    },
  });

  return NextResponse.json({ member: updated });
}
