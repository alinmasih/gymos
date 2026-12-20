import { describe, expect, it } from 'vitest';
import { generateReceiptPdf } from '@/lib/payments/pdf-receipt';

describe('PDF receipt generation', () => {
  it('creates a valid PDF document buffer from receipt snapshot', async () => {
    const bytes = await generateReceiptPdf({
      receiptNumber: 'GYM-00001',
      issuedAt: '2026-06-01T10:00:00.000Z',
      snapshot: {
        gym_name: 'IronPulse Fitness',
        gym_address: 'MG Road, Bengaluru, Karnataka, India',
        gym_email: 'desk@ironpulse.in',
        gym_phone: '+91 98765 43210',
        member_name: 'Aarav Sharma',
        member_phone: '+91 98765 00001',
        member_email: 'aarav@example.com',
        membership_plan: 'Quarterly Strength Pro',
        amount: 4500,
        currency: 'INR',
        payment_method: 'razorpay_link',
        payment_reference: 'pay_test_12345',
        payment_status: 'successful',
        issued_at: '2026-06-01T10:00:00.000Z',
      },
    });

    expect(bytes.byteLength).toBeGreaterThan(500);
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe('%PDF-');
  });
});
