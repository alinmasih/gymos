import { z } from 'zod';
import { AUTOMATION_EVENTS } from '@/models/integration';

const eventEnum = z.enum(
  AUTOMATION_EVENTS as unknown as [
    (typeof AUTOMATION_EVENTS)[number],
    ...(typeof AUTOMATION_EVENTS)[number][],
  ],
);

const httpsUrlSchema = z
  .string()
  .trim()
  .url('Enter a valid URL')
  .refine(
    (val) => val.toLowerCase().startsWith('https://'),
    'Webhook destination must use HTTPS',
  );

export const createWebhookSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Webhook name must be at least 2 characters')
    .max(80),
  endpointUrl: httpsUrlSchema,
  subscribedEvents: z
    .array(eventEnum)
    .min(1, 'Select at least one webhook event'),
  isActive: z.boolean().optional().default(true),
});

export const updateWebhookSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  endpointUrl: httpsUrlSchema.optional(),
  subscribedEvents: z.array(eventEnum).min(1).optional(),
  isActive: z.boolean().optional(),
  rotateSecret: z.boolean().optional(),
});

export type CreateWebhookInput = z.infer<typeof createWebhookSchema>;
export type UpdateWebhookInput = z.infer<typeof updateWebhookSchema>;
