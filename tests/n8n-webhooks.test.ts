import { describe, expect, it } from 'vitest';
import {
  generateWebhookSecret,
  maskWebhookSecret,
  signAutomationPayload,
} from '@/lib/integrations/n8n';
import { buildOpenApiSpec } from '@/lib/api/openapi';
import { createWebhookSchema } from '@/schemas/integration';

describe('n8n webhook signing, schemas, and OpenAPI spec', () => {
  it('enforces HTTPS URLs and valid event names on webhook creation', () => {
    expect(
      createWebhookSchema.safeParse({
        name: 'n8n Prod',
        endpointUrl: 'https://n8n.example.com/webhook/gymos',
        subscribedEvents: ['member.created', 'payment.successful'],
      }).success,
    ).toBe(true);

    expect(
      createWebhookSchema.safeParse({
        name: 'Insecure',
        endpointUrl: 'http://n8n.example.com/webhook/gymos',
        subscribedEvents: ['member.created'],
      }).success,
    ).toBe(false);
  });

  it('generates, masks, and deterministically HMAC-signs outbound payloads', () => {
    const secret = generateWebhookSecret();
    expect(secret.startsWith('whsec_')).toBe(true);

    const masked = maskWebhookSecret({ secret });
    expect(masked).not.toBe(secret);
    expect(masked.endsWith(secret.slice(-4))).toBe(true);

    const sig1 = signAutomationPayload({
      timestamp: '1766200000',
      rawBody: '{"event":"member.created"}',
      secret,
    });
    const sig2 = signAutomationPayload({
      timestamp: '1766200000',
      rawBody: '{"event":"member.created"}',
      secret,
    });
    expect(sig1.startsWith('sha256=')).toBe(true);
    expect(sig1).toBe(sig2);
  });

  it('builds a valid OpenAPI 3.1 specification containing core GymOS endpoints', () => {
    const spec = buildOpenApiSpec({ baseUrl: 'https://gymos.app' });
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.paths['/api/members']).toBeDefined();
    expect(spec.paths['/api/webhooks/razorpay']).toBeDefined();
    expect(spec.paths['/api/integrations/n8n']).toBeDefined();
  });
});
