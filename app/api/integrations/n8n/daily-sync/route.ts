import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getPublicEnv } from '@/lib/env';
import { authorizeN8nRequest } from '@/lib/integrations/n8n-auth';
import { signEnrollmentToken } from '@/lib/integrations/enrollment-token';
import {
  addDaysIso,
  deriveMembershipStatus,
  deriveTrialStatus,
  getTodayInTimezone,
  syncMemberStatus,
} from '@/lib/memberships/lifecycle';

/**
 * POST /api/integrations/n8n/daily-sync
 * Machine-to-machine endpoint called by n8n daily cron:
 * 1. Updates expired trials & memberships and syncs member statuses.
 * 2. Marks trials as 'no_response' if awaiting_response for >= 24 hours.
 * 3. Returns actionable notification lists with signed /enroll/[token] links.
 */
export async function POST(request: NextRequest) {
  const authError = authorizeN8nRequest(request);
  if (authError) {
    return authError;
  }

  let requestedGymId: string | null = null;
  try {
    const body = (await request.json()) as { gymId?: string };
    if (body?.gymId && typeof body.gymId === 'string') {
      requestedGymId = body.gymId;
    }
  } catch {
    // Optional JSON body
  }

  const admin = createSupabaseAdminClient();
  const appUrl = getPublicEnv().NEXT_PUBLIC_APP_URL;

  let gymsQuery = admin.from('gyms').select('id, name, timezone, currency');
  if (requestedGymId) {
    gymsQuery = gymsQuery.eq('id', requestedGymId);
  }
  const { data: gyms, error: gymsErr } = await gymsQuery;

  if (gymsErr) {
    return NextResponse.json({ error: gymsErr.message }, { status: 500 });
  }

  const nowMs = Date.now();
  const cutoff24hIso = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
  const cutoff3dIso = new Date(nowMs - 3 * 24 * 60 * 60 * 1000).toISOString();

  const newlyExpiredTrials: Array<Record<string, unknown>> = [];
  const noResponseFollowUps: Array<Record<string, unknown>> = [];
  const expiringMemberships2d: Array<Record<string, unknown>> = [];
  const pendingPayments3d: Array<Record<string, unknown>> = [];
  let updatedTrialsCount = 0;
  let updatedMembershipsCount = 0;
  let markedNoResponseCount = 0;

  for (const gym of gyms ?? []) {
    const today = getTodayInTimezone({ timezone: gym.timezone });
    const twoDaysAhead = addDaysIso({ isoDate: today, days: 2 });

    const [{ data: trials }, { data: memberships }, { data: payments }] =
      await Promise.all([
        admin
          .from('trials')
          .select('*, members (id, full_name, phone, email)')
          .eq('gym_id', gym.id),
        admin
          .from('memberships')
          .select('*, members (id, full_name, phone, email)')
          .eq('gym_id', gym.id),
        admin
          .from('payments')
          .select('*, members (id, full_name, phone, email)')
          .eq('gym_id', gym.id)
          .in('payment_status', ['pending', 'partially_paid'])
          .not('razorpay_payment_link_url', 'is', null),
      ]);

    const affectedMembers = new Set<string>();

    for (const tr of trials ?? []) {
      const member = Array.isArray(tr.members) ? tr.members[0] : tr.members;
      if (!member) continue;

      const effective = deriveTrialStatus({
        storedStatus: tr.status,
        startDate: tr.start_date,
        endDate: tr.end_date,
        today,
      });

      if (effective === 'expired' && tr.status === 'active') {
        await admin
          .from('trials')
          .update({ status: 'expired' })
          .eq('id', tr.id)
          .eq('gym_id', gym.id);
        updatedTrialsCount += 1;
        affectedMembers.add(tr.member_id);
      }

      if (effective === 'expired') {
        // 1. Newly expired trial that hasn't been sent the conversion WhatsApp message yet
        if (!tr.trial_ended_notified_at && tr.follow_up_status === 'none') {
          const token = signEnrollmentToken({
            payload: {
              type: 'trial_enroll',
              gymId: gym.id,
              trialId: tr.id,
              memberId: member.id,
            },
          });
          newlyExpiredTrials.push({
            gym_id: gym.id,
            gym_name: gym.name,
            trial_id: tr.id,
            member_id: member.id,
            member_name: member.full_name,
            member_phone: member.phone,
            member_email: member.email,
            end_date: tr.end_date,
            enroll_url: `${appUrl}/enroll/${token}`,
          });
        }
        // 2. Awaiting response for >= 24 hours -> transition to no_response
        else if (
          tr.follow_up_status === 'awaiting_response' &&
          tr.trial_ended_notified_at &&
          tr.trial_ended_notified_at <= cutoff24hIso
        ) {
          await admin
            .from('trials')
            .update({ follow_up_status: 'no_response' })
            .eq('id', tr.id)
            .eq('gym_id', gym.id);
          markedNoResponseCount += 1;

          const token = signEnrollmentToken({
            payload: {
              type: 'trial_enroll',
              gymId: gym.id,
              trialId: tr.id,
              memberId: member.id,
            },
          });
          noResponseFollowUps.push({
            gym_id: gym.id,
            gym_name: gym.name,
            trial_id: tr.id,
            member_id: member.id,
            member_name: member.full_name,
            member_phone: member.phone,
            member_email: member.email,
            follow_up_count: tr.follow_up_count,
            enroll_url: `${appUrl}/enroll/${token}`,
          });
        }
        // 3. Existing no_response -> daily follow-up up to 5 times
        else if (
          tr.follow_up_status === 'no_response' &&
          tr.follow_up_count < 5 &&
          (!tr.last_follow_up_at || tr.last_follow_up_at <= cutoff24hIso)
        ) {
          const token = signEnrollmentToken({
            payload: {
              type: 'trial_enroll',
              gymId: gym.id,
              trialId: tr.id,
              memberId: member.id,
            },
          });
          noResponseFollowUps.push({
            gym_id: gym.id,
            gym_name: gym.name,
            trial_id: tr.id,
            member_id: member.id,
            member_name: member.full_name,
            member_phone: member.phone,
            member_email: member.email,
            follow_up_count: tr.follow_up_count,
            enroll_url: `${appUrl}/enroll/${token}`,
          });
        }
      }
    }

    for (const ms of memberships ?? []) {
      const member = Array.isArray(ms.members) ? ms.members[0] : ms.members;
      if (!member) continue;

      const effective = deriveMembershipStatus({
        storedStatus: ms.status,
        endDate: ms.end_date,
        today,
      });

      if (effective === 'expired' && ms.status === 'active') {
        await admin
          .from('memberships')
          .update({ status: 'expired' })
          .eq('id', ms.id)
          .eq('gym_id', gym.id);
        updatedMembershipsCount += 1;
        affectedMembers.add(ms.member_id);
      }

      // 2-day before expiry reminder (exact 2 days ahead, not yet sent)
      if (
        effective === 'active' &&
        ms.end_date === twoDaysAhead &&
        !ms.renewal_reminder_sent_at
      ) {
        const token = signEnrollmentToken({
          payload: {
            type: 'membership_renew',
            gymId: gym.id,
            membershipId: ms.id,
            memberId: member.id,
          },
        });
        expiringMemberships2d.push({
          gym_id: gym.id,
          gym_name: gym.name,
          membership_id: ms.id,
          member_id: member.id,
          member_name: member.full_name,
          member_phone: member.phone,
          member_email: member.email,
          plan_name: ms.plan_name_snapshot,
          price: Number(ms.price_snapshot),
          currency: ms.currency_snapshot,
          end_date: ms.end_date,
          renewal_url: `${appUrl}/enroll/${token}`,
        });
      }
    }

    for (const memberId of affectedMembers) {
      await syncMemberStatus({
        supabase: admin,
        gymId: gym.id,
        memberId,
        today,
      });
    }

    for (const pay of payments ?? []) {
      const member = Array.isArray(pay.members) ? pay.members[0] : pay.members;
      if (!member) continue;

      const lastTouch = pay.last_reminder_sent_at ?? pay.created_at;
      if (lastTouch <= cutoff3dIso) {
        const remainingAmount = Math.max(
          0,
          Number(pay.amount) - Number(pay.paid_amount),
        );
        pendingPayments3d.push({
          gym_id: gym.id,
          gym_name: gym.name,
          payment_id: pay.id,
          member_id: member.id,
          member_name: member.full_name,
          member_phone: member.phone,
          member_email: member.email,
          amount: remainingAmount,
          currency: pay.currency,
          payment_link_url: pay.razorpay_payment_link_url,
          reminder_count: pay.reminder_count,
        });
      }
    }
  }

  return NextResponse.json({
    summary: {
      updated_trials_expired: updatedTrialsCount,
      updated_memberships_expired: updatedMembershipsCount,
      marked_no_response: markedNoResponseCount,
    },
    newly_expired_trials: newlyExpiredTrials,
    no_response_follow_ups: noResponseFollowUps,
    expiring_memberships_2d: expiringMemberships2d,
    pending_payments_3d: pendingPayments3d,
  });
}
