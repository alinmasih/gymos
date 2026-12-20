import { describe, expect, it } from 'vitest';
import {
  assignMembershipSchema,
  createTrialSchema,
  membershipPlanSchema,
} from '@/schemas/membership';

describe('membership & trial Zod schemas', () => {
  it('validates membership plan input and normalizes currency', () => {
    const valid = membershipPlanSchema.safeParse({
      name: 'Quarterly Pro',
      duration: 3,
      durationUnit: 'months',
      price: 4500,
      currency: 'inr',
      features: ['Gym floor', 'Locker'],
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.currency).toBe('INR');
    }

    expect(
      membershipPlanSchema.safeParse({
        name: 'Bad',
        duration: 0,
        durationUnit: 'months',
        price: -10,
        currency: 'INR',
      }).success,
    ).toBe(false);
  });

  it('validates trial and membership assignment inputs', () => {
    expect(
      createTrialSchema.safeParse({
        memberId: '550e8400-e29b-41d4-a716-446655440000',
        startDate: '2026-01-10',
        durationDays: 7,
      }).success,
    ).toBe(true);

    expect(
      assignMembershipSchema.safeParse({
        memberId: '550e8400-e29b-41d4-a716-446655440000',
        planId: '550e8400-e29b-41d4-a716-446655440001',
        startDate: '2026-01-10',
        activationMode: 'offline_paid',
      }).success,
    ).toBe(true);
  });
});
