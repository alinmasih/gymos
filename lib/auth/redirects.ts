const DEFAULT_AUTH_REDIRECT = '/dashboard';

/**
 * Sanitizes a post-authentication redirect path to prevent open-redirect attacks.
 * Only permits relative paths starting with a single forward slash.
 */
export function sanitizeRedirectPath({
  nextPath,
  fallback = DEFAULT_AUTH_REDIRECT,
}: {
  nextPath: string | null | undefined;
  fallback?: string;
}): string {
  if (!nextPath) {
    return fallback;
  }

  const trimmed = nextPath.trim();

  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return fallback;
  }

  if (trimmed.includes('\\')) {
    return fallback;
  }

  return trimmed;
}
