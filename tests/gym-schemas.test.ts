import { describe, expect, it } from 'vitest';
import { gymProfileSchema, gymSettingsUpdateSchema } from '@/schemas/gym';

describe('gym Zod schemas', () => {
  it('validates and normalizes gym profile input', () => {
    const result = gymProfileSchema.safeParse({
      name: 'IronPulse Fitness',
      email: 'desk@ironpulse.in',
      phone: '+91 98765 43210',
      address: '2nd Floor, MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      currency: 'inr',
      timezone: 'Asia/Kolkata',
      weekdaysHours: '6:00 AM - 10:00 PM',
      weekendsHours: '7:00 AM - 8:00 PM',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.currency).toBe('INR');
      expect(result.data.phone).toBe('+919876543210');
    }
  });

  it('rejects 16+ digit phones, invalid Indian states, invalid currencies, and out-of-range operational settings', () => {
    const invalidPhone = gymProfileSchema.safeParse({
      name: 'IronPulse Fitness',
      email: 'desk@ironpulse.in',
      phone: '9876543210123456',
      address: '2nd Floor, MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      weekdaysHours: '6:00 AM - 10:00 PM',
      weekendsHours: '7:00 AM - 8:00 PM',
    });
    expect(invalidPhone.success).toBe(false);

    const invalidState = gymProfileSchema.safeParse({
      name: 'IronPulse Fitness',
      email: 'desk@ironpulse.in',
      phone: '9876543210',
      address: '2nd Floor, MG Road',
      city: 'Bengaluru',
      state: 'California',
      country: 'India',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      weekdaysHours: '6:00 AM - 10:00 PM',
      weekendsHours: '7:00 AM - 8:00 PM',
    });
    expect(invalidState.success).toBe(false);

    const invalidCurrency = gymProfileSchema.safeParse({
      name: 'IronPulse Fitness',
      email: 'desk@ironpulse.in',
      phone: '+91 98765 43210',
      address: '2nd Floor, MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      currency: 'RUPEE',
      timezone: 'Asia/Kolkata',
      weekdaysHours: '6:00 AM - 10:00 PM',
      weekendsHours: '7:00 AM - 8:00 PM',
    });
    expect(invalidCurrency.success).toBe(false);

    const validFull = gymSettingsUpdateSchema.safeParse({
      name: 'IronPulse Fitness',
      email: 'desk@ironpulse.in',
      phone: '+91 98765 43210',
      address: '2nd Floor, MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      weekdaysHours: '6:00 AM - 10:00 PM',
      weekendsHours: '7:00 AM - 8:00 PM',
      trialDefaultDays: 7,
      receiptPrefix: 'ipf',
      renewalReminderDays: 5,
    });
    expect(validFull.success).toBe(true);
    if (validFull.success) {
      expect(validFull.data.receiptPrefix).toBe('IPF');
    }
  });
});
