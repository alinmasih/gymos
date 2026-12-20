import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authorizeApiTenant } from '@/lib/api/tenant-api';
import { dispatchAutomationEvent } from '@/lib/integrations/n8n';
import { checkRateLimit, rateLimitResponse } from '@/lib/security/rate-limit';
import {
  addDaysIso,
  deriveMembershipStatus,
  deriveTrialStatus,
  getTodayInTimezone,
} from '@/lib/memberships/lifecycle';

/**
 * POST /api/integrations/n8n/check-expiring — Scans active trials/memberships and dispatches expiring/expired events.
 */
export async function POST() {
  const auth = await authorizeApiTenant({
    requiredPermission: 'integrations:manage',
  });
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const rateLimit = await checkRateLimit({
    key: `integrations:check-expiring:${auth.context.activeGym.id}`,
    limit: 10,
    windowSeconds: 60,
  });
  if (!rateLimit.allowed) {
    return rateLimitResponse({ result: rateLimit });
  }

  const gymId = auth.context.activeGym.id;
  const supabase = await createSupabaseServerClient();
  const today = getTodayInTimezone({
    timezone: auth.context.activeGym.timezone,
  });
  const soonCutoff = addDaysIso({ isoDate: today, days: 3 });

  const [{ data: trials }, { data: memberships }] = await Promise.all([
    supabase.from('trials').select('*').eq('gym_id', gymId),
    supabase.from('memberships').select('*').eq('gym_id', gymId),
  ]);

  let emitted = 0;

  for (const trial of trials ?? []) {
    const effective = deriveTrialStatus({
      storedStatus: trial.status,
      startDate: trial.start_date,
      endDate: trial.end_date,
      today,
    });

    if (effective === 'active' && trial.end_date <= soonCutoff) {
      await dispatchAutomationEvent({
        gymId,
        eventType: 'trial.expiring',
        data: {
          trial_id: trial.id,
          member_id: trial.member_id,
          end_date: trial.end_date,
        },
      });
      emitted += 1;
    } else if (effective === 'expired' && trial.status === 'active') {
      await supabase
        .from('trials')
        .update({ status: 'expired' })
        .eq('id', trial.id)
        .eq('gym_id', gymId);
      await dispatchAutomationEvent({
        gymId,
        eventType: 'trial.expired',
        data: {
          trial_id: trial.id,
          member_id: trial.member_id,
          end_date: trial.end_date,
        },
      });
      emitted += 1;
    }
  }

  for (const ms of memberships ?? []) {
    const effective = deriveMembershipStatus({
      storedStatus: ms.status,
      endDate: ms.end_date,
      today,
    });

    if (effective === 'active' && ms.end_date <= soonCutoff) {
      await dispatchAutomationEvent({
        gymId,
        eventType: 'membership.expiring',
        data: {
          membership_id: ms.id,
          member_id: ms.member_id,
          plan_name: ms.plan_name_snapshot,
          end_date: ms.end_date,
        },
      });
      emitted += 1;
    } else if (effective === 'expired' && ms.status === 'active') {
      await supabase
        .from('memberships')
        .update({ status: 'expired' })
        .eq('id', ms.id)
        .eq('gym_id', gymId);
      await dispatchAutomationEvent({
        gymId,
        eventType: 'membership.expired',
        data: {
          membership_id: ms.id,
          member_id: ms.member_id,
          plan_name: ms.plan_name_snapshot,
          end_date: ms.end_date,
        },
      });
      emitted += 1;
    }
  }

  return NextResponse.json({ emitted });
}
