import { describe, expect, it } from 'vitest';
import {
  getGymDateWindows,
  toGymLocalDate,
} from '@/lib/analytics/date-ranges';
import { computeGymAnalyticsSnapshot } from '@/lib/analytics/metrics';
import { buildReportCsv } from '@/lib/analytics/csv-export';
import type {
  MemberRow,
  MembershipRow,
  PaymentRow,
  PaymentTransactionRow,
  TrialRow,
} from '@/models/database';

describe('gym analytics and CSV exports', () => {
  it('converts UTC timestamps accurately into Asia/Kolkata local dates', () => {
    // 2026-06-15T19:30:00Z is 2026-06-16 01:00:00 IST
    expect(
      toGymLocalDate({
        isoTimestamp: '2026-06-15T19:30:00.000Z',
        timezone: 'Asia/Kolkata',
      }),
    ).toBe('2026-06-16');

    const windows = getGymDateWindows({
      timezone: 'Asia/Kolkata',
      overrideToday: '2026-06-17', // Wednesday
    });
    expect(windows.today).toBe('2026-06-17');
    expect(windows.weekStart).toBe('2026-06-15');
    expect(windows.monthStart).toBe('2026-06-01');
  });

  it('aggregates member, revenue, refund, renewal, and trial conversion metrics and exports CSV', () => {
    const members: MemberRow[] = [
      {
        id: 'm1',
        gym_id: 'g1',
        member_code: 'MEM-0001',
        full_name: 'Aarav',
        phone: '+919876543210',
        phone_normalized: '+919876543210',
        email: 'aarav@example.com',
        date_of_birth: null,
        gender: null,
        address: null,
        emergency_contact: null,
        photo_url: null,
        joining_date: '2026-06-10',
        status: 'active',
        created_by: null,
        created_at: '2026-06-10T06:00:00.000Z',
        updated_at: '2026-06-10T06:00:00.000Z',
      },
      {
        id: 'm2',
        gym_id: 'g1',
        member_code: 'MEM-0002',
        full_name: 'Priya',
        phone: '+919876543211',
        phone_normalized: '+919876543211',
        email: null,
        date_of_birth: null,
        gender: null,
        address: null,
        emergency_contact: null,
        photo_url: null,
        joining_date: '2026-06-16',
        status: 'trial',
        created_by: null,
        created_at: '2026-06-16T06:00:00.000Z',
        updated_at: '2026-06-16T06:00:00.000Z',
      },
    ];

    const memberships: MembershipRow[] = [
      {
        id: 'ms1',
        gym_id: 'g1',
        member_id: 'm1',
        plan_id: 'p1',
        plan_name_snapshot: 'Monthly Pro',
        price_snapshot: 1500,
        currency_snapshot: 'INR',
        duration_snapshot: 1,
        duration_unit_snapshot: 'months',
        start_date: '2026-05-20',
        end_date: '2026-06-20',
        status: 'active',
        activation_mode: 'offline_paid',
        renewed_from_id: null,
        renewal_reminder_sent_at: null,
        created_by: null,
        created_at: '2026-05-20T06:00:00.000Z',
        updated_at: '2026-05-20T06:00:00.000Z',
      },
    ];

    const trials: TrialRow[] = [
      {
        id: 't1',
        gym_id: 'g1',
        member_id: 'm1',
        start_date: '2026-05-10',
        end_date: '2026-05-17',
        status: 'converted',
        notes: null,
        converted_membership_id: 'ms1',
        follow_up_status: 'converted',
        trial_ended_notified_at: null,
        last_follow_up_at: null,
        follow_up_count: 0,
        created_by: null,
        created_at: '2026-05-10T06:00:00.000Z',
        updated_at: '2026-05-20T06:00:00.000Z',
      },
      {
        id: 't2',
        gym_id: 'g1',
        member_id: 'm2',
        start_date: '2026-06-14',
        end_date: '2026-06-21',
        status: 'active',
        notes: null,
        converted_membership_id: null,
        follow_up_status: 'none',
        trial_ended_notified_at: null,
        last_follow_up_at: null,
        follow_up_count: 0,
        created_by: null,
        created_at: '2026-06-14T06:00:00.000Z',
        updated_at: '2026-06-14T06:00:00.000Z',
      },
    ];

    const payments: PaymentRow[] = [
      {
        id: 'pay1',
        gym_id: 'g1',
        member_id: 'm1',
        membership_id: 'ms1',
        amount: 1500,
        paid_amount: 1500,
        currency: 'INR',
        payment_status: 'successful',
        payment_method: 'upi',
        razorpay_payment_link_id: null,
        razorpay_payment_link_url: null,
        razorpay_payment_id: null,
        notes: null,
        last_reminder_sent_at: null,
        reminder_count: 0,
        created_by: null,
        created_at: '2026-06-16T06:00:00.000Z',
        paid_at: '2026-06-16T06:00:00.000Z',
        updated_at: '2026-06-16T06:00:00.000Z',
      },
      {
        id: 'pay2',
        gym_id: 'g1',
        member_id: 'm2',
        membership_id: null,
        amount: 1000,
        paid_amount: 400,
        currency: 'INR',
        payment_status: 'partially_paid',
        payment_method: 'razorpay_link',
        razorpay_payment_link_id: null,
        razorpay_payment_link_url: null,
        razorpay_payment_id: null,
        notes: null,
        last_reminder_sent_at: null,
        reminder_count: 0,
        created_by: null,
        created_at: '2026-06-16T08:00:00.000Z',
        paid_at: null,
        updated_at: '2026-06-16T08:00:00.000Z',
      },
    ];

    const transactions: PaymentTransactionRow[] = [
      {
        id: 'tx1',
        gym_id: 'g1',
        payment_id: 'pay1',
        transaction_type: 'payment',
        amount: 1500,
        currency: 'INR',
        payment_method: 'upi',
        provider_reference: null,
        notes: null,
        recorded_by: null,
        occurred_at: '2026-06-15T19:30:00.000Z', // IST: 2026-06-16
        created_at: '2026-06-15T19:30:00.000Z',
      },
      {
        id: 'tx2',
        gym_id: 'g1',
        payment_id: 'pay2',
        transaction_type: 'partial_payment',
        amount: 400,
        currency: 'INR',
        payment_method: 'upi',
        provider_reference: null,
        notes: null,
        recorded_by: null,
        occurred_at: '2026-06-16T09:00:00.000Z',
        created_at: '2026-06-16T09:00:00.000Z',
      },
      {
        id: 'tx3',
        gym_id: 'g1',
        payment_id: 'pay1',
        transaction_type: 'refund',
        amount: 200,
        currency: 'INR',
        payment_method: 'upi',
        provider_reference: null,
        notes: 'Adjustment',
        recorded_by: null,
        occurred_at: '2026-06-16T10:00:00.000Z',
        created_at: '2026-06-16T10:00:00.000Z',
      },
    ];

    const snapshot = computeGymAnalyticsSnapshot({
      members,
      memberships,
      trials,
      payments,
      transactions,
      recentActivity: [],
      timezone: 'Asia/Kolkata',
      renewalReminderDays: 7,
      overrideToday: '2026-06-16',
    });

    expect(snapshot.memberMetrics.total).toBe(2);
    expect(snapshot.memberMetrics.active).toBe(1);
    expect(snapshot.memberMetrics.trial).toBe(1);
    expect(snapshot.revenueMetrics.todayRevenue).toBe(1900);
    expect(snapshot.revenueMetrics.rangeRefunds).toBe(200);
    expect(snapshot.revenueMetrics.netRangeRevenue).toBe(1700);
    expect(snapshot.revenueMetrics.pendingPaymentsCount).toBe(1);
    expect(snapshot.revenueMetrics.pendingPaymentsBalance).toBe(600);
    expect(snapshot.membershipMetrics.expiringSoon).toBe(1);
    expect(snapshot.trialMetrics.conversionRate).toBe(50);

    const csv = buildReportCsv({
      type: 'members',
      snapshot,
      timezone: 'Asia/Kolkata',
    });
    expect(csv).toContain('MEM-0001');
    expect(csv).toContain('Aarav');
  });
});
