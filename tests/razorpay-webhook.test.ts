import crypto from 'crypto';
import { describe, expect, it } from 'vitest';
import { verifyRazorpayWebhookSignature } from '@/lib/payments/razorpay';
import {
  buildPaymentLinkWhatsAppMessage,
  buildWhatsAppClickToChatUrl,
} from '@/lib/whatsapp';

describe('Razorpay webhook signature and WhatsApp helpers', () => {
  it('verifies valid HMAC-SHA256 webhook signatures and rejects tampered or missing ones', () => {
    const secret = 'rzp_webhook_secret_test';
    const rawBody = JSON.stringify({ event: 'payment_link.paid', payload: {} });
    const validSig = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    expect(
      verifyRazorpayWebhookSignature({
        rawBody,
        signature: validSig,
        secret,
      }),
    ).toBe(true);

    expect(
      verifyRazorpayWebhookSignature({
        rawBody: rawBody + 'tampered',
        signature: validSig,
        secret,
      }),
    ).toBe(false);

    expect(
      verifyRazorpayWebhookSignature({
        rawBody,
        signature: null,
        secret,
      }),
    ).toBe(false);
  });

  it('builds valid WhatsApp Click-to-Chat URLs for Indian numbers', () => {
    const message = buildPaymentLinkWhatsAppMessage({
      memberName: 'Rohan',
      paymentLink: 'https://rzp.io/i/abc123',
      amount: 1500,
      currency: 'INR',
    });

    const url = buildWhatsAppClickToChatUrl({
      phone: '98765 43210',
      message,
    });

    expect(url.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('https://rzp.io/i/abc123');
  });
});
