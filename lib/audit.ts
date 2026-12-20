import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { Json } from '@/models/database';

/**
 * Records a tenant-scoped audit log entry for sensitive workspace actions.
 */
export async function recordAuditLog({
  gymId,
  userId,
  action,
  entityType,
  entityId,
  metadata = {},
}: {
  gymId: string;
  userId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Json;
}): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from('audit_logs').insert({
    gym_id: gymId,
    user_id: userId,
    action,
    entity_type: entityType,
    entity_id: entityId ?? null,
    metadata,
  });

  if (error) {
    console.error('Failed to write audit log:', error.message);
  }
}
