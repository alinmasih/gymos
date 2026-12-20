import crypto from 'crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { clearInMemoryRateLimits } from '@/lib/security/rate-limit';

const webhookInsertSingleMock = vi.fn();
const webhookSelectMaybeSingleMock = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    from: (table: string) => {
      if (table === 'webhook_events') {
        return {
          insert: () => ({
            select: () => ({
              single: () => webhookInsertSingleMock(),
            }),
          }),
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: () => webhookSelectMaybeSingleMock(),
              }),
            }),
          }),
        };
      }

      throw new Error(`Unexpected table query: ${table}`);
    },
  })),
}));

import { POST as razorpayWebhookPost } from '@/app/api/webhooks/razorpay/route';

function signBody({ body, secret }: { body: string; secret: string }): string {
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

describe('Razorpay webhook security and idempotency', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    clearInMemoryRateLimits();
    webhookInsertSingleMock.mockReset();
    webhookSelectMaybeSingleMock.mockReset();

    process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:6006';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_secret_123';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    clearInMemoryRateLimits();
  });

  it('rejects requests with invalid or missing signatures (401)', async () => {
    const body = JSON.stringify({ event: 'payment_link.paid', payload: {} });
    const req = new NextRequest('http://localhost/api/webhooks/razorpay', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': 'deadbeef',
      },
      body,
    });

    const res = await razorpayWebhookPost(req);
    expect(res.status).toBe(401);
  });

  it('rejects signed requests with malformed JSON payload (400)', async () => {
    const rawBody = '{invalid-json';
    const sig = signBody({
      body: rawBody,
      secret: 'whsec_test_secret_123',
    });

    const req = new NextRequest('http://localhost/api/webhooks/razorpay', {
      method: 'POST',
      headers: {
        'x-razorpay-signature': sig,
      },
      body: rawBody,
    });

    const res = await razorpayWebhookPost(req);
    expect(res.status).toBe(400);
  });

  it('returns deduplicated=true without reprocessing already processed webhook events', async () => {
    webhookInsertSingleMock.mockResolvedValue({
      data: null,
      error: { code: '23505', message: 'duplicate key value' },
    });
    webhookSelectMaybeSingleMock.mockResolvedValue({
      data: { id: 'evt-row-1', processing_status: 'processed' },
      error: null,
    });

    const body = JSON.stringify({ event: 'payment_link.paid', payload: {} });
    const sig = signBody({
      body,
      secret: 'whsec_test_secret_123',
    });

    const req = new NextRequest('http://localhost/api/webhooks/razorpay', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': sig,
        'x-razorpay-event-id': 'evt_duplicate_123',
      },
      body,
    });

    const res = await razorpayWebhookPost(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; deduplicated: boolean };
    expect(json).toEqual({ ok: true, deduplicated: true });
  });
});
