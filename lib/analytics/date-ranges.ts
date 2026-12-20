import { addDaysIso, getTodayInTimezone } from '@/lib/memberships/lifecycle';

/**
 * Formats an ISO timestamp into YYYY-MM-DD in the gym's configured timezone.
 */
export function toGymLocalDate({
  isoTimestamp,
  timezone,
}: {
  isoTimestamp: string;
  timezone: string;
}): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return isoTimestamp.slice(0, 10);
  }

  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Computes today, Monday-start week boundary, and month-start boundary in the gym's timezone.
 */
export function getGymDateWindows({
  timezone,
  overrideToday,
}: {
  timezone: string;
  overrideToday?: string;
}): {
  today: string;
  weekStart: string;
  monthStart: string;
} {
  const today = overrideToday ?? getTodayInTimezone({ timezone });
  const [year, month, day] = today.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const jsDay = utcDate.getUTCDay(); // 0=Sun, 1=Mon
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;

  return {
    today,
    weekStart: addDaysIso({ isoDate: today, days: diffToMonday }),
    monthStart: `${today.slice(0, 7)}-01`,
  };
}
