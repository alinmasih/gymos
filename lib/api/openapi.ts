import { AUTOMATION_EVENTS } from '@/models/integration';

/**
 * Generates the GymOS OpenAPI 3.1.0 specification document.
 */
export function buildOpenApiSpec({ baseUrl }: { baseUrl: string }) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'GymOS Multi-Tenant SaaS API',
      version: '1.0.0',
      description:
        'REST APIs and n8n webhook specifications for GymOS multi-tenant gym management.',
    },
    servers: [{ url: baseUrl }],
    tags: [
      { name: 'Members' },
      { name: 'Plans' },
      { name: 'Trials' },
      { name: 'Memberships' },
      { name: 'Payments' },
      { name: 'Receipts' },
      { name: 'Reports' },
      { name: 'Staff' },
      { name: 'Integrations' },
    ],
    paths: {
      '/api/members': {
        get: {
          tags: ['Members'],
          summary: 'List, search, filter, sort, and paginate gym members',
          responses: { '200': { description: 'Paginated member list' } },
        },
        post: {
          tags: ['Members'],
          summary: 'Register a new gym member (emits member.created)',
          responses: { '201': { description: 'Created member' } },
        },
      },
      '/api/members/{id}': {
        get: {
          tags: ['Members'],
          summary: 'Get member details and activity history',
          responses: { '200': { description: 'Member profile' } },
        },
        patch: {
          tags: ['Members'],
          summary: 'Update member fields or status (emits member.updated)',
          responses: { '200': { description: 'Updated member' } },
        },
      },
      '/api/members/import': {
        get: {
          tags: ['Members'],
          summary: 'List bulk member import jobs',
          responses: { '200': { description: 'Import job list' } },
        },
        post: {
          tags: ['Members'],
          summary: 'Execute confirmed Excel/CSV member import',
          responses: { '201': { description: 'Import job summary' } },
        },
      },
      '/api/members/import/{id}/errors': {
        get: {
          tags: ['Members'],
          summary: 'Download failed import rows CSV',
          responses: { '200': { description: 'CSV attachment' } },
        },
      },
      '/api/plans': {
        get: {
          tags: ['Plans'],
          summary: 'List gym membership plans',
          responses: { '200': { description: 'Plan list' } },
        },
        post: {
          tags: ['Plans'],
          summary: 'Create a membership plan',
          responses: { '201': { description: 'Created plan' } },
        },
      },
      '/api/trials': {
        get: {
          tags: ['Trials'],
          summary: 'List free trials with derived statuses',
          responses: { '200': { description: 'Trial list' } },
        },
        post: {
          tags: ['Trials'],
          summary: 'Create a free trial (emits trial.created)',
          responses: { '201': { description: 'Created trial' } },
        },
      },
      '/api/trials/{id}/convert': {
        post: {
          tags: ['Trials'],
          summary: 'Convert a trial to a membership (emits trial.converted)',
          responses: { '201': { description: 'Created membership & updated trial' } },
        },
      },
      '/api/memberships': {
        get: {
          tags: ['Memberships'],
          summary: 'List memberships for the active gym',
          responses: { '200': { description: 'Membership list' } },
        },
        post: {
          tags: ['Memberships'],
          summary: 'Assign a membership plan (emits membership.created)',
          responses: { '201': { description: 'Created membership' } },
        },
      },
      '/api/memberships/{id}/renew': {
        post: {
          tags: ['Memberships'],
          summary: 'Renew a membership (emits membership.renewed)',
          responses: { '201': { description: 'Renewed membership' } },
        },
      },
      '/api/payments': {
        get: {
          tags: ['Payments'],
          summary: 'List payments with date, member, status, and amount filters',
          responses: { '200': { description: 'Payment list' } },
        },
      },
      '/api/payments/create-link': {
        post: {
          tags: ['Payments'],
          summary:
            'Create Razorpay Payment Link or record desk payment (emits payment.created / payment.successful / receipt.generated)',
          responses: { '201': { description: 'Payment and optional receipt' } },
        },
      },
      '/api/payments/{id}/refund': {
        post: {
          tags: ['Payments'],
          summary: 'Record a separate refund transaction (emits payment.refunded)',
          responses: { '200': { description: 'Updated payment & refund transaction' } },
        },
      },
      '/api/webhooks/razorpay': {
        post: {
          tags: ['Payments'],
          summary:
            'Receive and verify signed Razorpay webhooks idempotently',
          responses: { '200': { description: 'Webhook processed or deduplicated' } },
        },
      },
      '/api/receipts/{id}': {
        get: {
          tags: ['Receipts'],
          summary: 'Retrieve an immutable receipt snapshot',
          responses: { '200': { description: 'Receipt record' } },
        },
      },
      '/api/receipts/{id}/pdf': {
        get: {
          tags: ['Receipts'],
          summary: 'Download immutable receipt PDF',
          responses: { '200': { description: 'PDF binary stream' } },
        },
      },
      '/api/dashboard': {
        get: {
          tags: ['Reports'],
          summary: 'Fetch gym-timezone-aware dashboard KPIs and renewals',
          responses: { '200': { description: 'Dashboard metrics payload' } },
        },
      },
      '/api/reports': {
        get: {
          tags: ['Reports'],
          summary: 'Fetch member, revenue, membership, and trial reports',
          responses: { '200': { description: 'Reports payload' } },
        },
      },
      '/api/reports/export': {
        get: {
          tags: ['Reports'],
          summary: 'Export CSV report (?type=members|revenue|memberships|trials)',
          responses: { '200': { description: 'CSV attachment' } },
        },
      },
      '/api/staff': {
        get: {
          tags: ['Staff'],
          summary: 'List staff roster, invitations, and audit logs',
          responses: { '200': { description: 'Staff management payload' } },
        },
      },
      '/api/integrations/n8n': {
        get: {
          tags: ['Integrations'],
          summary: 'List configured n8n webhooks and delivery logs',
          responses: { '200': { description: 'Webhooks & delivery logs' } },
        },
        post: {
          tags: ['Integrations'],
          summary: 'Register a new HTTPS n8n webhook endpoint',
          responses: { '201': { description: 'Webhook with one-time signing secret' } },
        },
      },
    },
    'x-gymos-webhook-events': [...AUTOMATION_EVENTS],
  };
}
