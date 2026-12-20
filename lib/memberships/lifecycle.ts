import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/models/database';
import type {
  DurationUnit,
  MembershipStatus,
  TrialStatus,
} from '@/models/membership';
import type { MemberStatus } from '@/models/member';

function parseIsoUtc({ isoDate }: { isoDate: string }): {
  year: number;
  month: number;
  day: number;
} {
  const [y, m, d] = isoDate.split('-').map(Number);
  return { year: y, month: m, day: d };
}

function formatUtcParts({
  year,
  month,
  day,
}: {
  year: number;
  month: number;
  day: number;
}): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function daysInMonth({ year, month }: { year: number; month: number }): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Returns the current YYYY-MM-DD date string in the gym's configured timezone.
 */
export function getTodayInTimezone({
  timezone,
}: {
  timezone: string;
}): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/**
 * Adds a number of days to an ISO YYYY-MM-DD date string in UTC.
 */
export function addDaysIso({
  isoDate,
  days,
}: {
  isoDate: string;
  days: number;
}): string {
  const { year, month, day } = parseIsoUtc({ isoDate });
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return utc.toISOString().slice(0, 10);
}

/**
 * Calculates an inclusive/calendar end date from a start date, duration, and unit.
 */
export function calculateEndDate({
  startDate,
  duration,
  durationUnit,
}: {
  startDate: string;
  duration: number;
  durationUnit: DurationUnit;
}): string {
  if (durationUnit === 'days') {
    return addDaysIso({ isoDate: startDate, days: duration });
  }

  if (durationUnit === 'weeks') {
    return addDaysIso({ isoDate: startDate, days: duration * 7 });
  }

  const { year, month, day } = parseIsoUtc({ isoDate: startDate });
  const totalMonths = durationUnit === 'years' ? duration * 12 : duration;

  const zeroBasedMonth = month - 1 + totalMonths;
  const targetYear = year + Math.floor(zeroBasedMonth / 12);
  const targetMonth = (zeroBasedMonth % 12) + 1;
  const maxDay = daysInMonth({ year: targetYear, month: targetMonth });
  const targetDay = Math.min(day, maxDay);

  return formatUtcParts({
    year: targetYear,
    month: targetMonth,
    day: targetDay,
  });
}

/**
 * Derives the effective trial status from stored state and the gym's current date.
 */
export function deriveTrialStatus({
  storedStatus,
  startDate,
  endDate,
  today,
}: {
  storedStatus: TrialStatus;
  startDate: string;
  endDate: string;
  today: string;
}): TrialStatus {
  if (storedStatus === 'converted' || storedStatus === 'cancelled') {
    return storedStatus;
  }

  if (today < startDate) {
    return 'upcoming';
  }

  if (today > endDate) {
    return 'expired';
  }

  return 'active';
}

/**
 * Derives the effective membership status from stored state and the gym's current date.
 */
export function deriveMembershipStatus({
  storedStatus,
  endDate,
  today,
}: {
  storedStatus: MembershipStatus;
  endDate: string;
  today: string;
}): MembershipStatus {
  if (storedStatus === 'pending_payment' || storedStatus === 'cancelled') {
    return storedStatus;
  }

  if (today > endDate) {
    return 'expired';
  }

  return 'active';
}

/**
 * Computes a non-overlapping renewal start date after an existing membership.
 */
export function computeRenewalStartDate({
  currentEndDate,
  today,
}: {
  currentEndDate: string;
  today: string;
}): string {
  if (currentEndDate >= today) {
    return addDaysIso({ isoDate: currentEndDate, days: 1 });
  }

  return today;
}

/**
 * Synchronizes a member's derived status based on their current memberships and trials.
 */
export async function syncMemberStatus({
  supabase,
  gymId,
  memberId,
  today,
}: {
  supabase: SupabaseClient<Database>;
  gymId: string;
  memberId: string;
  today: string;
}): Promise<MemberStatus | null> {
  const [{ data: member }, { data: memberships }, { data: trials }] =
    await Promise.all([
      supabase
        .from('members')
        .select('status')
        .eq('id', memberId)
        .eq('gym_id', gymId)
        .maybeSingle(),
      supabase
        .from('memberships')
        .select('status, end_date')
        .eq('member_id', memberId)
        .eq('gym_id', gymId),
      supabase
        .from('trials')
        .select('status, start_date, end_date')
        .eq('member_id', memberId)
        .eq('gym_id', gymId),
    ]);

  if (!member) {
    return null;
  }

  if (member.status === 'suspended') {
    return 'suspended';
  }

  const derivedMemberships = (memberships ?? []).map((ms) =>
    deriveMembershipStatus({
      storedStatus: ms.status,
      endDate: ms.end_date,
      today,
    }),
  );

  const derivedTrials = (trials ?? []).map((tr) =>
    deriveTrialStatus({
      storedStatus: tr.status,
      startDate: tr.start_date,
      endDate: tr.end_date,
      today,
    }),
  );

  let nextStatus: MemberStatus = 'inactive';

  if (derivedMemberships.includes('active')) {
    nextStatus = 'active';
  } else if (derivedTrials.includes('active')) {
    nextStatus = 'trial';
  } else if (
    derivedMemberships.includes('expired') ||
    derivedTrials.includes('expired')
  ) {
    nextStatus = 'expired';
  }

  if (nextStatus !== member.status) {
    await supabase
      .from('members')
      .update({ status: nextStatus })
      .eq('id', memberId)
      .eq('gym_id', gymId);
  }

  return nextStatus;
}
