import crypto from 'crypto';
import { getServerEnv } from '@/lib/env';

export type EnrollmentTokenInput =
  | {
      type: 'trial_enroll';
      gymId: string;
      trialId: string;
      memberId: string;
    }
  | {
      type: 'membership_renew';
      gymId: string;
      membershipId: string;
      memberId: string;
    };

export type EnrollmentTokenPayload = EnrollmentTokenInput & { exp: number };

function getSigningSecret(): string {
  const env = getServerEnv();
  return env.N8N_API_SECRET || env.SUPABASE_SERVICE_ROLE_KEY;
}

/**
 * Signs a public trial enrollment or membership renewal token using HMAC-SHA256.
 */
export function signEnrollmentToken({
  payload,
  secret,
}: {
  payload: EnrollmentTokenInput;
  secret?: string;
}): string {
  const fullPayload: EnrollmentTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 14, // 14 days
  } as EnrollmentTokenPayload;

  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString(
    'base64url',
  );
  const hmac = crypto
    .createHmac('sha256', secret ?? getSigningSecret())
    .update(encoded)
    .digest('base64url');

  return `${encoded}.${hmac}`;
}

/**
 * Verifies a signed public enrollment/renewal token and checks expiration.
 */
export function verifyEnrollmentToken({
  token,
  secret,
}: {
  token: string;
  secret?: string;
}): EnrollmentTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    return null;
  }

  const expectedSig = crypto
    .createHmac('sha256', secret ?? getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const providedBuf = Buffer.from(providedSig, 'utf8');

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as EnrollmentTokenPayload;

    if (
      !parsed ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    if (
      parsed.type !== 'trial_enroll' &&
      parsed.type !== 'membership_renew'
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}
