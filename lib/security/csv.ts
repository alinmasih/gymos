const DANGEROUS_CSV_PREFIX = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection by prefixing formula-like leading characters with a single quote.
 */
export function sanitizeCsvCell({ value }: { value: unknown }): string {
  if (value === null || value === undefined) {
    return '';
  }

  const str = String(value);
  if (DANGEROUS_CSV_PREFIX.test(str)) {
    return `'${str}`;
  }

  return str;
}

/**
 * Applies CSV formula-injection sanitization across all string/primitive fields in an export row object.
 */
export function sanitizeCsvRow<T extends Record<string, unknown>>({
  row,
}: {
  row: T;
}): Record<string, string | number> {
  const safe: Record<string, string | number> = {};
  for (const [key, val] of Object.entries(row)) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      safe[key] = val;
    } else {
      safe[key] = sanitizeCsvCell({ value: val });
    }
  }
  return safe;
}
