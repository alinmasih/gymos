-- GymOS Phase 5 Payments and Receipts Migration:
-- Tables: gym_payment_accounts, payments, payment_transactions, gym_receipt_counters, receipts, webhook_events
-- Triggers: atomic receipt_number generation, same-gym integrity checks, updated_at
-- RLS policies enforcing strict tenant isolation and receipt immutability

create table if not exists public.gym_payment_accounts (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null unique references public.gyms (id) on delete cascade,
  provider text not null default 'razorpay',
  account_mode text not null default 'platform_test' check (
    account_mode in ('platform_test', 'connected_account')
  ),
  razorpay_account_id text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_gym_payment_accounts_updated_at on public.gym_payment_accounts;
create trigger set_gym_payment_accounts_updated_at
  before update on public.gym_payment_accounts
  for each row
  execute function public.set_updated_at();

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete restrict,
  membership_id uuid references public.memberships (id) on delete set null,
  amount numeric(12, 2) not null check (amount > 0),
  paid_amount numeric(12, 2) not null default 0 check (paid_amount >= 0),
  currency text not null default 'INR',
  payment_status text not null default 'pending' check (
    payment_status in (
      'pending',
      'successful',
      'failed',
      'partially_paid',
      'refunded',
      'cancelled'
    )
  ),
  payment_method text not null default 'razorpay_link' check (
    payment_method in ('razorpay_link', 'cash', 'upi', 'card', 'bank_transfer')
  ),
  razorpay_payment_link_id text,
  razorpay_payment_link_url text,
  razorpay_payment_id text,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_payments_razorpay_link_id
  on public.payments (razorpay_payment_link_id)
  where razorpay_payment_link_id is not null;

create index if not exists idx_payments_gym_created
  on public.payments (gym_id, created_at desc);

create index if not exists idx_payments_gym_status
  on public.payments (gym_id, payment_status);

create index if not exists idx_payments_gym_member
  on public.payments (gym_id, member_id);

drop trigger if exists set_payments_updated_at on public.payments;
create trigger set_payments_updated_at
  before update on public.payments
  for each row
  execute function public.set_updated_at();

create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  payment_id uuid not null references public.payments (id) on delete restrict,
  transaction_type text not null check (
    transaction_type in ('payment', 'partial_payment', 'refund')
  ),
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'INR',
  payment_method text not null,
  provider_reference text,
  notes text,
  recorded_by uuid references public.profiles (id) on delete set null,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_payment_transactions_payment
  on public.payment_transactions (payment_id, occurred_at desc);

create index if not exists idx_payment_transactions_gym
  on public.payment_transactions (gym_id, occurred_at desc);

create table if not exists public.gym_receipt_counters (
  gym_id uuid primary key references public.gyms (id) on delete cascade,
  last_number integer not null default 0
);

alter table public.gym_receipt_counters enable row level security;

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete restrict,
  payment_id uuid not null references public.payments (id) on delete restrict,
  transaction_id uuid references public.payment_transactions (id) on delete set null,
  receipt_number text not null default '',
  snapshot_data jsonb not null default '{}'::jsonb,
  issued_at timestamptz not null default now(),
  unique (gym_id, receipt_number)
);

create unique index if not exists idx_receipts_unique_payment
  on public.receipts (payment_id);

create index if not exists idx_receipts_gym_issued
  on public.receipts (gym_id, issued_at desc);

create index if not exists idx_receipts_gym_member
  on public.receipts (gym_id, member_id);

create or replace function public.assign_receipt_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next integer;
  v_prefix text;
begin
  if new.receipt_number is null or length(trim(new.receipt_number)) = 0 then
    select nullif(trim(coalesce(gs.setting_value ->> 'receipt_prefix', '')), '')
    into v_prefix
    from public.gym_settings gs
    where gs.gym_id = new.gym_id
      and gs.setting_key = 'operations';

    if v_prefix is null then
      v_prefix := 'GYM';
    end if;

    insert into public.gym_receipt_counters (gym_id, last_number)
    values (new.gym_id, 1)
    on conflict (gym_id)
    do update set last_number = public.gym_receipt_counters.last_number + 1
    returning last_number into v_next;

    new.receipt_number := upper(v_prefix) || '-' || lpad(v_next::text, 5, '0');
  end if;

  return new;
end;
$$;

drop trigger if exists set_receipts_number on public.receipts;
create trigger set_receipts_number
  before insert on public.receipts
  for each row
  execute function public.assign_receipt_number();

create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  event_type text not null,
  gym_id uuid references public.gyms (id) on delete set null,
  payload_hash text,
  processing_status text not null default 'received' check (
    processing_status in ('received', 'processed', 'ignored', 'failed')
  ),
  error_message text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, event_id)
);

alter table public.webhook_events enable row level security;

-- Same-gym FK integrity triggers
create or replace function public.verify_payment_same_gym()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_gym uuid;
  v_membership_gym uuid;
begin
  select m.gym_id into v_member_gym
  from public.members m
  where m.id = new.member_id;

  if v_member_gym is null or v_member_gym <> new.gym_id then
    raise exception 'Payment member must belong to the same gym';
  end if;

  if new.membership_id is not null then
    select ms.gym_id into v_membership_gym
    from public.memberships ms
    where ms.id = new.membership_id;

    if v_membership_gym is null or v_membership_gym <> new.gym_id then
      raise exception 'Payment membership must belong to the same gym';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_payments_same_gym on public.payments;
create trigger trg_payments_same_gym
  before insert or update on public.payments
  for each row
  execute function public.verify_payment_same_gym();

create or replace function public.verify_payment_transaction_same_gym()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment_gym uuid;
begin
  select p.gym_id into v_payment_gym
  from public.payments p
  where p.id = new.payment_id;

  if v_payment_gym is null or v_payment_gym <> new.gym_id then
    raise exception 'Payment transaction must belong to the same gym';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_payment_transactions_same_gym on public.payment_transactions;
create trigger trg_payment_transactions_same_gym
  before insert on public.payment_transactions
  for each row
  execute function public.verify_payment_transaction_same_gym();

create or replace function public.verify_receipt_same_gym()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_gym uuid;
  v_payment_gym uuid;
begin
  select m.gym_id into v_member_gym
  from public.members m
  where m.id = new.member_id;

  select p.gym_id into v_payment_gym
  from public.payments p
  where p.id = new.payment_id;

  if v_member_gym is null or v_member_gym <> new.gym_id then
    raise exception 'Receipt member must belong to the same gym';
  end if;

  if v_payment_gym is null or v_payment_gym <> new.gym_id then
    raise exception 'Receipt payment must belong to the same gym';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_receipts_same_gym on public.receipts;
create trigger trg_receipts_same_gym
  before insert on public.receipts
  for each row
  execute function public.verify_receipt_same_gym();

-- Enable Row Level Security
alter table public.gym_payment_accounts enable row level security;
alter table public.payments enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.receipts enable row level security;

-- gym_payment_accounts policies
drop policy if exists gym_payment_accounts_select_member on public.gym_payment_accounts;
create policy gym_payment_accounts_select_member
  on public.gym_payment_accounts
  for select
  to authenticated
  using (public.is_gym_member(gym_id));

drop policy if exists gym_payment_accounts_insert_owner on public.gym_payment_accounts;
create policy gym_payment_accounts_insert_owner
  on public.gym_payment_accounts
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner']));

drop policy if exists gym_payment_accounts_update_owner on public.gym_payment_accounts;
create policy gym_payment_accounts_update_owner
  on public.gym_payment_accounts
  for update
  to authenticated
  using (public.has_gym_role(gym_id, array['owner']))
  with check (public.has_gym_role(gym_id, array['owner']));

-- payments policies
drop policy if exists payments_select_member on public.payments;
create policy payments_select_member
  on public.payments
  for select
  to authenticated
  using (public.is_gym_member(gym_id));

drop policy if exists payments_insert_staff on public.payments;
create policy payments_insert_staff
  on public.payments
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));

drop policy if exists payments_update_staff on public.payments;
create policy payments_update_staff
  on public.payments
  for update
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']))
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));

-- payment_transactions policies (append-only)
drop policy if exists payment_transactions_select_member on public.payment_transactions;
create policy payment_transactions_select_member
  on public.payment_transactions
  for select
  to authenticated
  using (public.is_gym_member(gym_id));

drop policy if exists payment_transactions_insert_staff on public.payment_transactions;
create policy payment_transactions_insert_staff
  on public.payment_transactions
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));

-- receipts policies (immutable: SELECT and INSERT only, no UPDATE/DELETE)
drop policy if exists receipts_select_member on public.receipts;
create policy receipts_select_member
  on public.receipts
  for select
  to authenticated
  using (public.is_gym_member(gym_id));

drop policy if exists receipts_insert_staff on public.receipts;
create policy receipts_insert_staff
  on public.receipts
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));
