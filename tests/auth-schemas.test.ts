import { describe, expect, it } from 'vitest';
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signUpSchema,
} from '@/schemas/auth';

describe('auth Zod schemas', () => {
  it('validates login input', () => {
    expect(
      loginSchema.safeParse({
        email: 'owner@gymos.app',
        password: 'password123',
      }).success,
    ).toBe(true);

    expect(
      loginSchema.safeParse({
        email: 'bad-email',
        password: 'short',
      }).success,
    ).toBe(false);
  });

  it('requires matching passwords on sign up', () => {
    const mismatch = signUpSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'owner@gymos.app',
      password: 'password123',
      confirmPassword: 'different123',
    });

    expect(mismatch.success).toBe(false);

    const valid = signUpSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'owner@gymos.app',
      password: 'password123',
      confirmPassword: 'password123',
    });

    expect(valid.success).toBe(true);
  });

  it('validates forgot password email', () => {
    expect(
      forgotPasswordSchema.safeParse({ email: 'staff@gymos.app' }).success,
    ).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: 'invalid' }).success).toBe(
      false,
    );
  });

  it('requires matching passwords on reset password', () => {
    expect(
      resetPasswordSchema.safeParse({
        password: 'newpassword123',
        confirmPassword: 'newpassword123',
      }).success,
    ).toBe(true);

    expect(
      resetPasswordSchema.safeParse({
        password: 'newpassword123',
        confirmPassword: 'mismatch123',
      }).success,
    ).toBe(false);
  });
});
