import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AuditLogRow,
  Database,
  MemberRow,
  MembershipRow,
  PaymentRow,
  PaymentTransactionRow,
  TrialRow,
} from '@/models/database';
import {
  addDaysIso,
  deriveMembershipStatus,
  deriveTrialStatus,
} from '@/lib/memberships/lifecycle';
import {
  getGymDateWindows,
  toGymLocalDate,
} from '@/lib/analytics/date-ranges';

export type UpcomingRenewalItem = {
  membershipId: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  memberPhone: string;
  planName: string;
  endDate: string;
  price: number;
  currency: string;
};

export type GymAnalyticsSnapshot = {
  windows: {
    today: string;
    weekStart: string;
    monthStart: string;
    dateFrom: string;
    dateTo: string;
    renewalWindowEnd: string;
  };
  memberMetrics: {
    total: number;
    active: number;
    trial: number;
    expired: number;
    inactive: number;
    suspended: number;
    newInRange: number;
    growthSeries: Array<{ month: string; registrations: number }>;
  };
  revenueMetrics: {
    todayRevenue: number;
    weekRevenue: number;
    monthRevenue: number;
    rangeRevenue: number;
    rangeRefunds: number;
    netRangeRevenue: number;
    pendingPaymentsCount: number;
    pendingPaymentsBalance: number;
    dailySeries: Array<{ date: string; collected: number; refunded: number }>;
    statusBreakdown: Array<{ status: string; count: number; amount: number }>;
  };
  membershipMetrics: {
    total: number;
    active: number;
    expiringSoon: number;
    expired: number;
    pendingPayment: number;
    cancelled: number;
    renewals: number;
    upcomingRenewals: UpcomingRenewalItem[];
    planPopularity: Array<{
      planName: string;
      count: number;
      revenue: number;
    }>;
  };
  trialMetrics: {
    total: number;
    upcoming: number;
    active: number;
    expired: number;
    converted: number;
    cancelled: number;
    conversionRate: number;
  };
  recentActivity: AuditLogRow[];
  rawRecords: {
    members: MemberRow[];
    memberships: MembershipRow[];
    trials: TrialRow[];
    payments: PaymentRow[];
    transactions: PaymentTransactionRow[];
  };
};

/**
 * Pure computation engine producing all GymOS dashboard & report metrics from gym-scoped records.
 */
export function computeGymAnalyticsSnapshot({
  members,
  memberships,
  trials,
  payments,
  transactions,
  recentActivity,
  timezone,
  renewalReminderDays,
  dateFrom,
  dateTo,
  overrideToday,
}: {
  members: MemberRow[];
  memberships: MembershipRow[];
  trials: TrialRow[];
  payments: PaymentRow[];
  transactions: PaymentTransactionRow[];
  recentActivity: AuditLogRow[];
  timezone: string;
  renewalReminderDays: number;
  dateFrom?: string;
  dateTo?: string;
  overrideToday?: string;
}): GymAnalyticsSnapshot {
  const { today, weekStart, monthStart } = getGymDateWindows({
    timezone,
    overrideToday,
  });
  const effectiveFrom = dateFrom?.trim() || monthStart;
  const effectiveTo = dateTo?.trim() || today;
  const renewalWindowEnd = addDaysIso({
    isoDate: today,
    days: renewalReminderDays,
  });

  const memberById = new Map<string, MemberRow>();
  for (const member of members) {
    memberById.set(member.id, member);
  }

  // 1. Member Metrics
  const memberCounts = {
    total: members.length,
    active: 0,
    trial: 0,
    expired: 0,
    inactive: 0,
    suspended: 0,
    newInRange: 0,
  };
  const growthMap = new Map<string, number>();

  for (const member of members) {
    memberCounts[member.status] += 1;
    if (
      member.joining_date >= effectiveFrom &&
      member.joining_date <= effectiveTo
    ) {
      memberCounts.newInRange += 1;
    }
    const monthKey = member.joining_date.slice(0, 7);
    growthMap.set(monthKey, (growthMap.get(monthKey) ?? 0) + 1);
  }

  const growthSeries = Array.from(growthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([month, registrations]) => ({ month, registrations }));

  // 2. Revenue Metrics (based on payment_transactions occurred_at in gym TZ)
  let todayRevenue = 0;
  let weekRevenue = 0;
  let monthRevenue = 0;
  let rangeRevenue = 0;
  let rangeRefunds = 0;

  const dailyMap = new Map<string, { collected: number; refunded: number }>();

  for (const tx of transactions) {
    const localDate = toGymLocalDate({
      isoTimestamp: tx.occurred_at,
      timezone,
    });
    const amount = Number(tx.amount);

    if (tx.transaction_type === 'refund') {
      if (localDate >= effectiveFrom && localDate <= effectiveTo) {
        rangeRefunds += amount;
        const entry = dailyMap.get(localDate) ?? { collected: 0, refunded: 0 };
        entry.refunded += amount;
        dailyMap.set(localDate, entry);
      }
      continue;
    }

    if (localDate === today) {
      todayRevenue += amount;
    }
    if (localDate >= weekStart && localDate <= today) {
      weekRevenue += amount;
    }
    if (localDate >= monthStart && localDate <= today) {
      monthRevenue += amount;
    }
    if (localDate >= effectiveFrom && localDate <= effectiveTo) {
      rangeRevenue += amount;
      const entry = dailyMap.get(localDate) ?? { collected: 0, refunded: 0 };
      entry.collected += amount;
      dailyMap.set(localDate, entry);
    }
  }

  const dailySeries = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, vals]) => ({
      date,
      collected: Number(vals.collected.toFixed(2)),
      refunded: Number(vals.refunded.toFixed(2)),
    }));

  let pendingPaymentsCount = 0;
  let pendingPaymentsBalance = 0;
  const statusMap = new Map<string, { count: number; amount: number }>();

  for (const payment of payments) {
    if (
      payment.payment_status === 'pending' ||
      payment.payment_status === 'partially_paid'
    ) {
      pendingPaymentsCount += 1;
      pendingPaymentsBalance += Math.max(
        0,
        Number(payment.amount) - Number(payment.paid_amount),
      );
    }

    const localCreated = toGymLocalDate({
      isoTimestamp: payment.created_at,
      timezone,
    });
    if (localCreated >= effectiveFrom && localCreated <= effectiveTo) {
      const entry = statusMap.get(payment.payment_status) ?? {
        count: 0,
        amount: 0,
      };
      entry.count += 1;
      entry.amount += Number(payment.amount);
      statusMap.set(payment.payment_status, entry);
    }
  }

  const statusBreakdown = Array.from(statusMap.entries()).map(
    ([status, val]) => ({
      status,
      count: val.count,
      amount: Number(val.amount.toFixed(2)),
    }),
  );

  // 3. Membership Metrics
  const msCounts = {
    total: memberships.length,
    active: 0,
    expiringSoon: 0,
    expired: 0,
    pendingPayment: 0,
    cancelled: 0,
    renewals: 0,
  };
  const upcomingRenewals: UpcomingRenewalItem[] = [];
  const planMap = new Map<string, { count: number; revenue: number }>();

  for (const ms of memberships) {
    const effective = deriveMembershipStatus({
      storedStatus: ms.status,
      endDate: ms.end_date,
      today,
    });

    if (ms.renewed_from_id) {
      msCounts.renewals += 1;
    }

    if (effective === 'active') {
      msCounts.active += 1;
      if (ms.end_date >= today && ms.end_date <= renewalWindowEnd) {
        msCounts.expiringSoon += 1;
        const member = memberById.get(ms.member_id);
        upcomingRenewals.push({
          membershipId: ms.id,
          memberId: ms.member_id,
          memberName: member?.full_name ?? 'Member',
          memberCode: member?.member_code ?? '',
          memberPhone: member?.phone ?? '',
          planName: ms.plan_name_snapshot,
          endDate: ms.end_date,
          price: Number(ms.price_snapshot),
          currency: ms.currency_snapshot,
        });
      }
    } else if (effective === 'expired') {
      msCounts.expired += 1;
    } else if (effective === 'pending_payment') {
      msCounts.pendingPayment += 1;
    } else if (effective === 'cancelled') {
      msCounts.cancelled += 1;
    }

    if (effective !== 'cancelled') {
      const planEntry = planMap.get(ms.plan_name_snapshot) ?? {
        count: 0,
        revenue: 0,
      };
      planEntry.count += 1;
      if (effective === 'active' || effective === 'expired') {
        planEntry.revenue += Number(ms.price_snapshot);
      }
      planMap.set(ms.plan_name_snapshot, planEntry);
    }
  }

  upcomingRenewals.sort((a, b) => a.endDate.localeCompare(b.endDate));

  const planPopularity = Array.from(planMap.entries())
    .map(([planName, val]) => ({
      planName,
      count: val.count,
      revenue: Number(val.revenue.toFixed(2)),
    }))
    .sort((a, b) => b.count - a.count);

  // 4. Trial Metrics
  const trialCounts = {
    total: trials.length,
    upcoming: 0,
    active: 0,
    expired: 0,
    converted: 0,
    cancelled: 0,
  };

  for (const trial of trials) {
    const effective = deriveTrialStatus({
      storedStatus: trial.status,
      startDate: trial.start_date,
      endDate: trial.end_date,
      today,
    });
    trialCounts[effective] += 1;
  }

  const conversionRate =
    trialCounts.total > 0
      ? Number(((trialCounts.converted / trialCounts.total) * 100).toFixed(1))
      : 0;

  return {
    windows: {
      today,
      weekStart,
      monthStart,
      dateFrom: effectiveFrom,
      dateTo: effectiveTo,
      renewalWindowEnd,
    },
    memberMetrics: {
      ...memberCounts,
      growthSeries,
    },
    revenueMetrics: {
      todayRevenue: Number(todayRevenue.toFixed(2)),
      weekRevenue: Number(weekRevenue.toFixed(2)),
      monthRevenue: Number(monthRevenue.toFixed(2)),
      rangeRevenue: Number(rangeRevenue.toFixed(2)),
      rangeRefunds: Number(rangeRefunds.toFixed(2)),
      netRangeRevenue: Number((rangeRevenue - rangeRefunds).toFixed(2)),
      pendingPaymentsCount,
      pendingPaymentsBalance: Number(pendingPaymentsBalance.toFixed(2)),
      dailySeries,
      statusBreakdown,
    },
    membershipMetrics: {
      ...msCounts,
      upcomingRenewals,
      planPopularity,
    },
    trialMetrics: {
      ...trialCounts,
      conversionRate,
    },
    recentActivity,
    rawRecords: {
      members,
      memberships,
      trials,
      payments,
      transactions,
    },
  };
}

/**
 * Fetches gym-scoped operational records from Supabase and computes dashboard/report metrics.
 */
export async function loadGymAnalyticsSnapshot({
  supabase,
  gymId,
  timezone,
  renewalReminderDays,
  dateFrom,
  dateTo,
}: {
  supabase: SupabaseClient<Database>;
  gymId: string;
  timezone: string;
  renewalReminderDays?: number;
  dateFrom?: string;
  dateTo?: string;
}): Promise<GymAnalyticsSnapshot> {
  const [
    { data: members },
    { data: memberships },
    { data: trials },
    { data: payments },
    { data: transactions },
    { data: recentActivity },
    settingsResult,
  ] = await Promise.all([
    supabase.from('members').select('*').eq('gym_id', gymId),
    supabase.from('memberships').select('*').eq('gym_id', gymId),
    supabase.from('trials').select('*').eq('gym_id', gymId),
    supabase.from('payments').select('*').eq('gym_id', gymId),
    supabase.from('payment_transactions').select('*').eq('gym_id', gymId),
    supabase
      .from('audit_logs')
      .select('*')
      .eq('gym_id', gymId)
      .order('created_at', { ascending: false })
      .limit(12),
    renewalReminderDays === undefined
      ? supabase
          .from('gym_settings')
          .select('setting_value')
          .eq('gym_id', gymId)
          .eq('setting_key', 'operations')
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const rawSettings = settingsResult?.data?.setting_value;
  const resolvedReminderDays =
    renewalReminderDays !== undefined
      ? renewalReminderDays
      : rawSettings &&
          typeof rawSettings === 'object' &&
          !Array.isArray(rawSettings) &&
          typeof (rawSettings as Record<string, unknown>)
            .renewal_reminder_days === 'number'
        ? ((rawSettings as Record<string, unknown>)
            .renewal_reminder_days as number)
        : 7;

  return computeGymAnalyticsSnapshot({
    members: members ?? [],
    memberships: memberships ?? [],
    trials: trials ?? [],
    payments: payments ?? [],
    transactions: transactions ?? [],
    recentActivity: recentActivity ?? [],
    timezone,
    renewalReminderDays: resolvedReminderDays,
    dateFrom,
    dateTo,
  });
}
