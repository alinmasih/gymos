import { describe, expect, it } from 'vitest';
import {
  extractIndianPhoneDigits,
  normalizeEmail,
  normalizeGender,
  normalizePhone,
  parseFlexibleDate,
} from '@/lib/members/normalize';
import { buildMemberWritePayload, memberFormSchema } from '@/schemas/member';

describe('member normalization and Zod schemas', () => {
  it('normalizes valid Indian +91 numbers and rejects 16+ digit or invalid numbers', () => {
    expect(normalizePhone({ phone: '9876543210' })).toBe('+919876543210');
    expect(normalizePhone({ phone: '098765 43210' })).toBe('+919876543210');
    expect(normalizePhone({ phone: '+91 98765-43210' })).toBe('+919876543210');
    expect(normalizePhone({ phone: '9876543210123456' })).toBeNull();
    expect(normalizePhone({ phone: '+9198765432101234' })).toBeNull();
    expect(normalizePhone({ phone: '+14155551234' })).toBeNull();
    expect(normalizePhone({ phone: '5123456789' })).toBeNull();
    expect(normalizePhone({ phone: '12345' })).toBeNull();
    expect(normalizePhone({ phone: 'abc9876543210' })).toBeNull();

    expect(extractIndianPhoneDigits({ value: '+91 9876543210999' })).toBe(
      '9876543210',
    );
    expect(extractIndianPhoneDigits({ value: '09876543210' })).toBe(
      '9876543210',
    );
  });

  it('normalizes emails, genders, and flexible dates', () => {
    expect(normalizeEmail({ email: '  Rohan@Example.COM ' })).toBe(
      'rohan@example.com',
    );
    expect(normalizeGender({ raw: 'Male' })).toBe('male');
    expect(normalizeGender({ raw: 'F' })).toBe('female');
    expect(normalizeGender({ raw: 'unknown-xyz' })).toBe('INVALID');

    expect(parseFlexibleDate({ raw: '1996-08-15' })).toBe('1996-08-15');
    expect(parseFlexibleDate({ raw: '15/08/1996' })).toBe('1996-08-15');
    expect(parseFlexibleDate({ raw: '30/02/2020' })).toBe('INVALID');
  });

  it('validates member form input and builds normalized write payload', () => {
    const parsed = memberFormSchema.safeParse({
      fullName: 'Priya Nair',
      phone: '9876543210',
      email: 'PRIYA@GYMOS.IN',
      dateOfBirth: '1994-05-12',
      gender: 'female',
      address: 'Kochi',
      emergencyContact: 'Arjun (+919876500000)',
      joiningDate: '2026-01-15',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      const payload = buildMemberWritePayload({ input: parsed.data });
      expect(payload.phone_normalized).toBe('+919876543210');
      expect(payload.email).toBe('priya@gymos.in');
    }
  });
});
