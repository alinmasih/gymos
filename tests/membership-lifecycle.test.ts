import { describe, expect, it } from 'vitest';
import {
  calculateEndDate,
  computeRenewalStartDate,
  deriveMembershipStatus,
  deriveTrialStatus,
} from '@/lib/memberships/lifecycle';

describe('membership & trial lifecycle helpers', () => {
  it('calculates end dates across days, weeks, months, month-ends, and years', () => {
    expect(
      calculateEndDate({
        startDate: '2026-01-01',
        duration: 7,
        durationUnit: 'days',
      }),
    ).toBe('2026-01-08');

    expect(
      calculateEndDate({
        startDate: '2026-01-01',
        duration: 2,
        durationUnit: 'weeks',
      }),
    ).toBe('2026-01-15');

    expect(
      calculateEndDate({
        startDate: '2026-01-31',
        duration: 1,
        durationUnit: 'months',
      }),
    ).toBe('2026-02-28');

    expect(
      calculateEndDate({
        startDate: '2024-02-29',
        duration: 1,
        durationUnit: 'years',
      }),
    ).toBe('2025-02-28');
  });

  it('derives trial status from dates while preserving converted and cancelled', () => {
    expect(
      deriveTrialStatus({
        storedStatus: 'active',
        startDate: '2026-05-10',
        endDate: '2026-05-17',
        today: '2026-05-08',
      }),
    ).toBe('upcoming');

    expect(
      deriveTrialStatus({
        storedStatus: 'active',
        startDate: '2026-05-10',
        endDate: '2026-05-17',
        today: '2026-05-15',
      }),
    ).toBe('active');

    expect(
      deriveTrialStatus({
        storedStatus: 'active',
        startDate: '2026-05-10',
        endDate: '2026-05-17',
        today: '2026-05-18',
      }),
    ).toBe('expired');

    expect(
      deriveTrialStatus({
        storedStatus: 'converted',
        startDate: '2026-05-10',
        endDate: '2026-05-17',
        today: '2026-05-18',
      }),
    ).toBe('converted');
  });

  it('derives membership status and non-overlapping renewal start dates', () => {
    expect(
      deriveMembershipStatus({
        storedStatus: 'active',
        endDate: '2026-06-01',
        today: '2026-06-02',
      }),
    ).toBe('expired');

    expect(
      deriveMembershipStatus({
        storedStatus: 'pending_payment',
        endDate: '2026-06-01',
        today: '2026-06-02',
      }),
    ).toBe('pending_payment');

    expect(
      computeRenewalStartDate({
        currentEndDate: '2026-06-15',
        today: '2026-06-10',
      }),
    ).toBe('2026-06-16');

    expect(
      computeRenewalStartDate({
        currentEndDate: '2026-06-01',
        today: '2026-06-10',
      }),
    ).toBe('2026-06-10');
  });
});
