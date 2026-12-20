import type { MemberGender } from '@/models/member';

/**
 * Normalizes an Indian mobile phone number into strict +91XXXXXXXXXX format.
 * Rejects numbers shorter than 10 digits, longer than 10 subscriber digits, or non-[6-9] prefixes.
 */
export function normalizePhone({
  phone,
}: {
  phone: string | null | undefined;
}): string | null {
  if (!phone) {
    return null;
  }

  const trimmed = phone.trim();
  if (!trimmed || /[a-zA-Z]/.test(trimmed)) {
    return null;
  }

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');

  if (hasPlus) {
    if (digits.length === 12 && digits.startsWith('91')) {
      const subscriber = digits.slice(2);
      if (/^[6-9]\d{9}$/.test(subscriber)) {
        return `+91${subscriber}`;
      }
    }
    return null;
  }

  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }

  if (digits.length === 11 && digits.startsWith('0')) {
    const subscriber = digits.slice(1);
    if (/^[6-9]\d{9}$/.test(subscriber)) {
      return `+91${subscriber}`;
    }
  }

  if (digits.length === 12 && digits.startsWith('91')) {
    const subscriber = digits.slice(2);
    if (/^[6-9]\d{9}$/.test(subscriber)) {
      return `+91${subscriber}`;
    }
  }

  return null;
}

/**
 * Extracts up to 10 Indian subscriber digits from raw user input or stored +91 phone strings.
 */
export function extractIndianPhoneDigits({
  value,
}: {
  value: string | null | undefined;
}): string {
  if (!value) {
    return '';
  }

  const trimmed = value.trim();
  let digits = trimmed.replace(/\D/g, '');

  if (trimmed.startsWith('+91') && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length > 10 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  return digits.slice(0, 10);
}

/**
 * Normalizes an email address to lowercase trimmed form, or null when blank.
 */
export function normalizeEmail({
  email,
}: {
  email: string | null | undefined;
}): string | null {
  if (!email) {
    return null;
  }

  const trimmed = email.trim().toLowerCase();
  return trimmed || null;
}

/**
 * Normalizes flexible gender inputs to GymOS enum values, returning 'INVALID' if unrecognized.
 */
export function normalizeGender({
  raw,
}: {
  raw: string | null | undefined;
}): MemberGender | null | 'INVALID' {
  if (!raw || !raw.trim()) {
    return null;
  }

  const value = raw.trim().toLowerCase();

  if (value === 'm' || value === 'male' || value === 'man') {
    return 'male';
  }

  if (value === 'f' || value === 'female' || value === 'woman') {
    return 'female';
  }

  if (value === 'other' || value === 'non-binary' || value === 'nonbinary') {
    return 'other';
  }

  if (
    value === 'prefer_not_to_say' ||
    value === 'prefer not to say' ||
    value === 'na' ||
    value === 'n/a'
  ) {
    return 'prefer_not_to_say';
  }

  return 'INVALID';
}

function isValidCalendarDate({
  year,
  month,
  day,
}: {
  year: number;
  month: number;
  day: number;
}): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function formatIsoDate({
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

/**
 * Parses YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, or Date objects into ISO YYYY-MM-DD.
 * Returns null if blank, or 'INVALID' if unparseable.
 */
export function parseFlexibleDate({
  raw,
}: {
  raw: string | Date | number | null | undefined;
}): string | null | 'INVALID' {
  if (raw === null || raw === undefined) {
    return null;
  }

  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) {
      return 'INVALID';
    }

    return formatIsoDate({
      year: raw.getUTCFullYear(),
      month: raw.getUTCMonth() + 1,
      day: raw.getUTCDate(),
    });
  }

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 1 || raw > 100000) {
      return 'INVALID';
    }

    // Excel serial date (epoch 1899-12-30)
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const date = new Date(utcMs);
    if (Number.isNaN(date.getTime())) {
      return 'INVALID';
    }

    return formatIsoDate({
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
    });
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate({ year, month, day })) {
      return 'INVALID';
    }
    return formatIsoDate({ year, month, day });
  }

  const dmyMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (!isValidCalendarDate({ year, month, day })) {
      return 'INVALID';
    }
    return formatIsoDate({ year, month, day });
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return 'INVALID';
  }

  return formatIsoDate({
    year: parsed.getUTCFullYear(),
    month: parsed.getUTCMonth() + 1,
    day: parsed.getUTCDate(),
  });
}
