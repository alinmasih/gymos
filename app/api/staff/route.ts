import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant, jsonError } from '@/lib/api/tenant-api';

/**
 * GET /api/staff — Returns gym staff roster, pending/past invitations, and audit logs.
 */
export async function GET() {
  const auth = await authorizeApiTenant({ requiredPermission: 'staff:manage' });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const supabase = await createSupabaseServerClient();
  const gymId = auth.context.activeGym.id;

  const [{ data: staff, error: staffErr }, { data: invitations }, { data: auditLogs }] =
    await Promise.all([
      supabase
        .from('gym_members')
        .select('*, profiles (id, full_name, email, phone)')
        .eq('gym_id', gymId)
        .order('created_at', { ascending: true }),
      supabase
        .from('staff_invitations')
        .select('*')
        .eq('gym_id', gymId)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('audit_logs')
        .select('*')
        .eq('gym_id', gymId)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

  if (staffErr) {
    return jsonError({ message: staffErr.message, status: 500 });
  }

  return NextResponse.json({
    staff: staff ?? [],
    invitations: invitations ?? [],
    auditLogs: auditLogs ?? [],
  });
}
