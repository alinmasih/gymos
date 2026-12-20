import crypto from 'crypto';
import { getServerEnv } from '@/lib/env';

export interface RazorpayPaymentLinkResponse {
  id: string;
  short_url: string;
  status: string;
  amount: number;
  currency: string;
}

/**
 * Creates a Razorpay Payment Link via server-side API credentials.
 */
export async function createRazorpayPaymentLink({
  amount,
  currency,
  description,
  customerName,
  customerPhone,
  customerEmail,
  acceptPartial,
  notes,
  callbackUrl,
}: {
  amount: number;
  currency: string;
  description: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  acceptPartial: boolean;
  notes: Record<string, string>;
  callbackUrl?: string;
}): Promise<RazorpayPaymentLinkResponse> {
  const env = getServerEnv();
  const keyId = env.RAZORPAY_KEY_ID;
  const keySecret = env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error('Razorpay API credentials are not configured on the server.');
  }

  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const amountInSmallestUnit = Math.round(amount * 100);

  const payload = {
    amount: amountInSmallestUnit,
    currency: currency.toUpperCase(),
    accept_partial: acceptPartial,
    description,
    customer: {
      name: customerName,
      contact: customerPhone,
      ...(customerEmail ? { email: customerEmail } : {}),
    },
    notify: {
      sms: false,
      email: false,
    },
    reminder_enable: false,
    notes,
    ...(callbackUrl ? { callback_url: callbackUrl, callback_method: 'get' } : {}),
  };

  const response = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json()) as RazorpayPaymentLinkResponse & {
    error?: { description?: string };
  };

  if (!response.ok || !data.id || !data.short_url) {
    throw new Error(
      data.error?.description ?? 'Razorpay failed to create payment link.',
    );
  }

  return data;
}

/**
 * Verifies a Razorpay webhook HMAC-SHA256 signature using constant-time comparison.
 */
export function verifyRazorpayWebhookSignature({
  rawBody,
  signature,
  secret,
}: {
  rawBody: string;
  signature: string | null | undefined;
  secret: string | null | undefined;
}): boolean {
  if (!signature || !secret) {
    return false;
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const actualBuf = Buffer.from(signature.trim(), 'utf8');

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}
