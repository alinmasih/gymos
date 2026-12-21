import { describe, expect, it } from 'vitest';
import {
  signEnrollmentToken,
  verifyEnrollmentToken,
} from '@/lib/integrations/enrollment-token';

describe('enrollment-token', () => {
  const secret = 'test-secret-for-hmac-signing-12345';

  it('signs and verifies a trial_enroll token', () => {
    const token = signEnrollmentToken({
      secret,
      payload: {
        type: 'trial_enroll',
        gymId: '11111111-1111-1111-1111-111111111111',
        trialId: '22222222-2222-2222-2222-222222222222',
        memberId: '33333333-3333-3333-3333-333333333333',
      },
    });

    const verified = verifyEnrollmentToken({ token, secret });
    expect(verified).not.toBeNull();
    expect(verified?.type).toBe('trial_enroll');
    if (verified?.type === 'trial_enroll') {
      expect(verified.trialId).toBe('22222222-2222-2222-2222-222222222222');
      expect(verified.gymId).toBe('11111111-1111-1111-1111-111111111111');
    }
  });

  it('rejects tampered tokens', () => {
    const token = signEnrollmentToken({
      secret,
      payload: {
        type: 'membership_renew',
        gymId: '11111111-1111-1111-1111-111111111111',
        membershipId: '44444444-4444-4444-4444-444444444444',
        memberId: '33333333-3333-3333-3333-333333333333',
      },
    });

    const [encoded, sig] = token.split('.');
    const tampered = `${encoded}.${sig?.slice(0, -2)}xx`;

    expect(verifyEnrollmentToken({ token: tampered, secret })).toBeNull();
    expect(verifyEnrollmentToken({ token, secret: 'wrong-secret' })).toBeNull();
  });
});
