import { createClient } from '@supabase/supabase-js';
import { getServerEnv } from '@/lib/env';
import type { Database } from '@/models/database';

/**
 * Creates a server-only Supabase admin client using the service-role key.
 * Bypasses PostgreSQL RLS: restrict strictly to verified webhooks, migrations, and internal admin jobs.
 */
export function createSupabaseAdminClient() {
  const env = getServerEnv();

  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}
