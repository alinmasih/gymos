import { z } from 'zod';

export const PAYMENT_METHODS = [
  'razorpay_link',
  'cash',
  'upi',
  'card',
  'bank_transfer',
] as const;

export const OFFLINE_PAYMENT_METHODS = [
  'cash',
  'upi',
  'card',
  'bank_transfer',
] as const;

export const createPaymentSchema = z.object({
  memberId: z.string().uuid('Select a valid member'),
  membershipId: z.string().uuid().optional().or(z.literal('')),
  amount: z
    .number()
    .positive('Amount must be greater than zero')
    .max(10000000, 'Amount is too large'),
  paymentMethod: z.enum(PAYMENT_METHODS).default('razorpay_link'),
  acceptPartial: z.boolean().optional().default(false),
  notes: z.string().trim().max(300).optional().or(z.literal('')),
});

export const partialPaymentSchema = z.object({
  amount: z
    .number()
    .positive('Partial payment amount must be greater than zero')
    .max(10000000),
  paymentMethod: z.enum(OFFLINE_PAYMENT_METHODS).default('upi'),
  providerReference: z.string().trim().max(120).optional().or(z.literal('')),
  notes: z.string().trim().max(300).optional().or(z.literal('')),
});

export const refundPaymentSchema = z.object({
  amount: z
    .number()
    .positive('Refund amount must be greater than zero')
    .max(10000000),
  providerReference: z.string().trim().max(120).optional().or(z.literal('')),
  notes: z
    .string()
    .trim()
    .min(2, 'Enter a reason for the refund')
    .max(300),
});

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type PartialPaymentInput = z.infer<typeof partialPaymentSchema>;
export type RefundPaymentInput = z.infer<typeof refundPaymentSchema>;
