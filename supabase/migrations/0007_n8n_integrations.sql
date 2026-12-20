-- GymOS Phase 8 n8n Automation Integration Migration:
-- Tables: automation_webhooks, automation_webhook_deliveries
-- RLS policies restricting webhook secrets and delivery logs to owners and managers

create table if not exists public.automation_webhooks (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  name text not null default 'n8n Webhook',
  endpoint_url text not null check (endpoint_url ~* '^https://'),
  secret text not null,
  subscribed_events text[] not null default '{}',
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_automation_webhooks_gym_active
  on public.automation_webhooks (gym_id, is_active);

drop trigger if exists set_automation_webhooks_updated_at on public.automation_webhooks;
create trigger set_automation_webhooks_updated_at
  before update on public.automation_webhooks
  for each row
  execute function public.set_updated_at();

create table if not exists public.automation_webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  webhook_id uuid not null references public.automation_webhooks (id) on delete cascade,
  event_type text not null,
  event_id text not null,
  payload jsonb not null default '{}'::jsonb,
  delivery_status text not null default 'pending' check (
    delivery_status in ('pending', 'delivered', 'failed')
  ),
  attempt_count integer not null default 0,
  response_status integer,
  response_body text,
  error_message text,
  last_attempted_at timestamptz,
  next_retry_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_automation_deliveries_gym_created
  on public.automation_webhook_deliveries (gym_id, created_at desc);

create index if not exists idx_automation_deliveries_webhook
  on public.automation_webhook_deliveries (webhook_id, created_at desc);

-- Enable Row Level Security
alter table public.automation_webhooks enable row level security;
alter table public.automation_webhook_deliveries enable row level security;

-- automation_webhooks policies (restricted to owner and manager)
drop policy if exists automation_webhooks_select_manager on public.automation_webhooks;
create policy automation_webhooks_select_manager
  on public.automation_webhooks
  for select
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager']));

drop policy if exists automation_webhooks_insert_manager on public.automation_webhooks;
create policy automation_webhooks_insert_manager
  on public.automation_webhooks
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner', 'manager']));

drop policy if exists automation_webhooks_update_manager on public.automation_webhooks;
create policy automation_webhooks_update_manager
  on public.automation_webhooks
  for update
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager']))
  with check (public.has_gym_role(gym_id, array['owner', 'manager']));

drop policy if exists automation_webhooks_delete_manager on public.automation_webhooks;
create policy automation_webhooks_delete_manager
  on public.automation_webhooks
  for delete
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager']));

-- automation_webhook_deliveries policies
drop policy if exists automation_deliveries_select_manager on public.automation_webhook_deliveries;
create policy automation_deliveries_select_manager
  on public.automation_webhook_deliveries
  for select
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager']));

drop policy if exists automation_deliveries_insert_manager on public.automation_webhook_deliveries;
create policy automation_deliveries_insert_manager
  on public.automation_webhook_deliveries
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner', 'manager']));

drop policy if exists automation_deliveries_update_manager on public.automation_webhook_deliveries;
create policy automation_deliveries_update_manager
  on public.automation_webhook_deliveries
  for update
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager']))
  with check (public.has_gym_role(gym_id, array['owner', 'manager']));
