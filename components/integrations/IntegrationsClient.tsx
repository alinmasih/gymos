'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  CopyIcon,
  ExternalLinkIcon,
  KeyRoundIcon,
  Loader2Icon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
  WebhookIcon,
} from 'lucide-react';
import type { AutomationWebhookDeliveryRow } from '@/models/database';
import {
  AUTOMATION_EVENTS,
  type PublicWebhookSummary,
} from '@/models/integration';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
import { Checkbox } from '@/components/shared/ui/checkbox';
import { Input } from '@/components/shared/ui/input';
import { Alert, AlertDescription } from '@/components/shared/ui/alert';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/shared/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/shared/ui/dialog';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/shared/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/shared/ui/table';

interface IntegrationsClientProps {
  webhooks: PublicWebhookSummary[];
  deliveries: AutomationWebhookDeliveryRow[];
  appUrl: string;
}

/**
 * n8n webhook configuration, delivery log & retry manager, and OpenAPI documentation view.
 */
export function IntegrationsClient({
  webhooks,
  deliveries,
  appUrl,
}: IntegrationsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Create webhook dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('n8n Production Workflows');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    'member.created',
    'payment.successful',
    'receipt.generated',
  ]);

  function toggleEvent(eventType: string, checked: boolean) {
    if (checked) {
      setSelectedEvents((prev) =>
        prev.includes(eventType) ? prev : [...prev, eventType],
      );
    } else {
      setSelectedEvents((prev) => prev.filter((e) => e !== eventType));
    }
  }

  function handleCreateWebhook(event: React.FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setRevealedSecret(null);

    startTransition(async () => {
      const response = await fetch('/api/integrations/n8n', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          endpointUrl,
          subscribedEvents: selectedEvents,
          isActive: true,
        }),
      });
      const data = (await response.json()) as {
        signingSecret?: string;
        error?: string;
      };

      if (!response.ok) {
        setErrorMessage(data.error ?? 'Unable to create webhook.');
        return;
      }

      setRevealedSecret(data.signingSecret ?? null);
      setEndpointUrl('');
      setCreateOpen(false);
      router.refresh();
    });
  }

  function handleToggleActive(wh: PublicWebhookSummary) {
    setErrorMessage(null);
    startTransition(async () => {
      await fetch(`/api/integrations/n8n/${wh.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !wh.is_active }),
      });
      router.refresh();
    });
  }

  function handleRotateSecret(wh: PublicWebhookSummary) {
    setErrorMessage(null);
    setRevealedSecret(null);
    startTransition(async () => {
      const res = await fetch(`/api/integrations/n8n/${wh.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rotateSecret: true }),
      });
      const data = (await res.json()) as { signingSecret?: string };
      if (res.ok && data.signingSecret) {
        setRevealedSecret(data.signingSecret);
      }
      router.refresh();
    });
  }

  function handleTestWebhook(wh: PublicWebhookSummary) {
    setErrorMessage(null);
    startTransition(async () => {
      const res = await fetch(`/api/integrations/n8n/${wh.id}/test`, {
        method: 'POST',
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setErrorMessage(data.error ?? 'Test delivery failed.');
      }
      router.refresh();
    });
  }

  function handleDeleteWebhook(wh: PublicWebhookSummary) {
    setErrorMessage(null);
    startTransition(async () => {
      await fetch(`/api/integrations/n8n/${wh.id}`, { method: 'DELETE' });
      router.refresh();
    });
  }

  function handleRetryDelivery(deliveryId: string) {
    setErrorMessage(null);
    startTransition(async () => {
      await fetch(`/api/integrations/n8n/deliveries/${deliveryId}/retry`, {
        method: 'POST',
      });
      router.refresh();
    });
  }

  function handleSweepExpiring() {
    setErrorMessage(null);
    startTransition(async () => {
      await fetch('/api/integrations/n8n/check-expiring', { method: 'POST' });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Connect GymOS events to n8n workflows using HMAC-signed HTTPS
          webhooks.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending}
            onClick={handleSweepExpiring}
          >
            <RefreshCwIcon className="w-4 h-4 mr-1.5" />
            Check Expiring Trials/Plans
          </Button>
          <Button
            onClick={() => {
              setErrorMessage(null);
              setCreateOpen(true);
            }}
          >
            <PlusIcon className="w-4 h-4 mr-1.5" />
            Add n8n Webhook
          </Button>
        </div>
      </div>

      {errorMessage ? (
        <Alert variant="destructive">
          <AlertCircleIcon className="h-4 w-4" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      {revealedSecret ? (
        <Alert className="border-emerald-500/50 text-emerald-700 dark:text-emerald-300">
          <CheckCircle2Icon className="h-4 w-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs break-all">
              Save this signing secret now (it will not be shown in full again):{' '}
              <code className="font-mono font-semibold">{revealedSecret}</code>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                await navigator.clipboard.writeText(revealedSecret);
                setCopiedSecret(true);
                setTimeout(() => setCopiedSecret(false), 1800);
              }}
            >
              <CopyIcon className="w-3.5 h-3.5 mr-1" />
              {copiedSecret ? 'Copied' : 'Copy Secret'}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <Tabs defaultValue="webhooks" className="space-y-4">
        <TabsList>
          <TabsTrigger value="webhooks">
            Webhooks ({webhooks.length})
          </TabsTrigger>
          <TabsTrigger value="deliveries">
            Delivery Logs ({deliveries.length})
          </TabsTrigger>
          <TabsTrigger value="docs">API &amp; n8n Docs</TabsTrigger>
        </TabsList>

        <TabsContent value="webhooks">
          <Card className="border-gray-200 dark:border-gray-800">
            <CardContent className="pt-6">
              {webhooks.length === 0 ? (
                <div className="py-12 flex flex-col items-center text-center text-gray-500">
                  <WebhookIcon className="w-10 h-10 mb-3 opacity-50" />
                  <p className="font-medium text-gray-900 dark:text-gray-100">
                    No n8n webhooks configured
                  </p>
                  <p className="text-sm mt-1">
                    Add an HTTPS n8n webhook URL to automate welcome messages,
                    renewal reminders, and payment notifications.
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>HTTPS Endpoint</TableHead>
                      <TableHead>Secret</TableHead>
                      <TableHead>Events</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {webhooks.map((wh) => (
                      <TableRow key={wh.id}>
                        <TableCell className="font-medium">{wh.name}</TableCell>
                        <TableCell className="font-mono text-xs max-w-[220px] truncate">
                          {wh.endpoint_url}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {wh.secret_preview}
                        </TableCell>
                        <TableCell className="text-xs text-gray-500">
                          {wh.subscribed_events.length} events
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={wh.is_active ? 'default' : 'secondary'}
                          >
                            {wh.is_active ? 'active' : 'paused'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right space-x-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending}
                            onClick={() => handleTestWebhook(wh)}
                          >
                            <PlayIcon className="w-3.5 h-3.5 mr-1" />
                            Test
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isPending}
                            onClick={() => handleRotateSecret(wh)}
                          >
                            <KeyRoundIcon className="w-3.5 h-3.5 mr-1" />
                            Rotate
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isPending}
                            onClick={() => handleToggleActive(wh)}
                          >
                            {wh.is_active ? 'Pause' : 'Enable'}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isPending}
                            onClick={() => handleDeleteWebhook(wh)}
                          >
                            <Trash2Icon className="w-3.5 h-3.5 text-rose-500" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="deliveries">
          <Card className="border-gray-200 dark:border-gray-800">
            <CardContent className="pt-6">
              {deliveries.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">
                  No webhook deliveries recorded yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Event</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>HTTP</TableHead>
                      <TableHead>Attempts</TableHead>
                      <TableHead>Error</TableHead>
                      <TableHead>Timestamp</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deliveries.map((del) => (
                      <TableRow key={del.id}>
                        <TableCell className="font-mono text-xs font-medium">
                          {del.event_type}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              del.delivery_status === 'delivered'
                                ? 'default'
                                : del.delivery_status === 'failed'
                                  ? 'destructive'
                                  : 'secondary'
                            }
                          >
                            {del.delivery_status}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {del.response_status ?? '—'}
                        </TableCell>
                        <TableCell>{del.attempt_count}</TableCell>
                        <TableCell className="text-xs text-rose-600 dark:text-rose-400 max-w-[180px] truncate">
                          {del.error_message ?? '—'}
                        </TableCell>
                        <TableCell className="text-xs text-gray-500">
                          {new Date(del.created_at).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right">
                          {del.delivery_status === 'failed' ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isPending}
                              onClick={() => handleRetryDelivery(del.id)}
                            >
                              <RefreshCwIcon className="w-3.5 h-3.5 mr-1" />
                              Retry
                            </Button>
                          ) : (
                            '—'
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="docs">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="border-gray-200 dark:border-gray-800">
              <CardHeader>
                <CardTitle>OpenAPI 3.1 Specification</CardTitle>
                <CardDescription>
                  Machine-readable API documentation for GymOS REST endpoints.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <p className="text-gray-600 dark:text-gray-400">
                  Import or inspect the OpenAPI schema directly from{' '}
                  <code>{appUrl}/api/docs</code>.
                </p>
                <Button variant="outline" asChild>
                  <a href="/api/docs" target="_blank" rel="noreferrer">
                    <ExternalLinkIcon className="w-4 h-4 mr-1.5" />
                    Open OpenAPI JSON
                  </a>
                </Button>
              </CardContent>
            </Card>

            <Card className="border-gray-200 dark:border-gray-800">
              <CardHeader>
                <CardTitle>Verifying Webhook Signatures in n8n</CardTitle>
                <CardDescription>
                  Every outbound webhook includes HMAC-SHA256 verification
                  headers.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs font-mono bg-gray-50 dark:bg-gray-900 p-4 rounded-lg border">
                <div>X-GymOS-Event: payment.successful</div>
                <div>X-GymOS-Delivery-Id: evt_...</div>
                <div>X-GymOS-Timestamp: 1766200000</div>
                <div>
                  X-GymOS-Signature: sha256=hmac_sha256(secret,
                  &quot;timestamp.rawBody&quot;)
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Register n8n Webhook</DialogTitle>
            <DialogDescription>
              Only HTTPS destinations are allowed. A signing secret will be
              generated automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateWebhook} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Name *</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                HTTPS Endpoint URL *
              </label>
              <Input
                type="url"
                placeholder="https://n8n.yourdomain.com/webhook/gymos"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Subscribed Events *</label>
              <div className="grid gap-2 sm:grid-cols-2 p-3 rounded-lg border border-gray-200 dark:border-gray-800 max-h-56 overflow-y-auto">
                {AUTOMATION_EVENTS.map((ev) => (
                  <label
                    key={ev}
                    className="flex items-center gap-2 text-xs font-mono cursor-pointer"
                  >
                    <Checkbox
                      checked={selectedEvents.includes(ev)}
                      onCheckedChange={(checked) =>
                        toggleEvent(ev, checked === true)
                      }
                    />
                    <span>{ev}</span>
                  </label>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending || selectedEvents.length === 0}
              >
                {isPending ? (
                  <Loader2Icon className="w-4 h-4 animate-spin" />
                ) : (
                  'Save Webhook'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
