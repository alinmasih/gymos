export const AUTOMATION_EVENTS = [
  'member.created',
  'member.updated',
  'trial.created',
  'trial.expiring',
  'trial.expired',
  'trial.converted',
  'membership.created',
  'membership.expiring',
  'membership.expired',
  'membership.renewed',
  'payment.created',
  'payment.successful',
  'payment.failed',
  'payment.refunded',
  'receipt.generated',
] as const;

export type AutomationEventType = (typeof AUTOMATION_EVENTS)[number];

export type PublicWebhookSummary = {
  id: string;
  gym_id: string;
  name: string;
  endpoint_url: string;
  secret_preview: string;
  subscribed_events: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
};
