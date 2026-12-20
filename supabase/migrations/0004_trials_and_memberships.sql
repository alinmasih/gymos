-- GymOS Phase 4 Trials and Memberships Migration:
-- Tables: membership_plans, trials, memberships
-- Triggers: same-gym foreign key enforcement, updated_at
-- RLS policies enforcing strict gym-level tenant isolation

create table if not exists public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  name text not null,
  description text,
  duration integer not null check (duration > 0),
  duration_unit text not null check (
    duration_unit in ('days', 'weeks', 'months', 'years')
  ),
  price numeric(12, 2) not null check (price >= 0),
  currency text not null default 'INR',
  features text[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_membership_plans_gym_status
  on public.membership_plans (gym_id, status);

drop trigger if exists set_membership_plans_updated_at on public.membership_plans;
create trigger set_membership_plans_updated_at
  before update on public.membership_plans
  for each row
  execute function public.set_updated_at();

create table if not exists public.trials (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete restrict,
  start_date date not null,
  end_date date not null,
  status text not null default 'active' check (
    status in ('upcoming', 'active', 'expired', 'converted', 'cancelled')
  ),
  notes text,
  converted_membership_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_trials_dates check (end_date >= start_date)
);

create index if not exists idx_trials_gym_status
  on public.trials (gym_id, status);

create index if not exists idx_trials_gym_member
  on public.trials (gym_id, member_id);

create index if not exists idx_trials_gym_end_date
  on public.trials (gym_id, end_date);

drop trigger if exists set_trials_updated_at on public.trials;
create trigger set_trials_updated_at
  before update on public.trials
  for each row
  execute function public.set_updated_at();

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete restrict,
  plan_id uuid references public.membership_plans (id) on delete set null,
  plan_name_snapshot text not null,
  price_snapshot numeric(12, 2) not null check (price_snapshot >= 0),
  currency_snapshot text not null default 'INR',
  duration_snapshot integer not null check (duration_snapshot > 0),
  duration_unit_snapshot text not null check (
    duration_unit_snapshot in ('days', 'weeks', 'months', 'years')
  ),
  start_date date not null,
  end_date date not null,
  status text not null default 'pending_payment' check (
    status in ('pending_payment', 'active', 'expired', 'cancelled')
  ),
  activation_mode text not null default 'offline_paid' check (
    activation_mode in ('offline_paid', 'online_pending')
  ),
  renewed_from_id uuid references public.memberships (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_memberships_dates check (end_date >= start_date)
);

create index if not exists idx_memberships_gym_status
  on public.memberships (gym_id, status);

create index if not exists idx_memberships_gym_member
  on public.memberships (gym_id, member_id);

create index if not exists idx_memberships_gym_end_date
  on public.memberships (gym_id, end_date);

drop trigger if exists set_memberships_updated_at on public.memberships;
create trigger set_memberships_updated_at
  before update on public.memberships
  for each row
  execute function public.set_updated_at();

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'trials_converted_membership_id_fkey'
  ) then
    alter table public.trials
      add constraint trials_converted_membership_id_fkey
      foreign key (converted_membership_id)
      references public.memberships (id)
      on delete set null;
  end if;
end;
$$;

-- Prevent cross-gym foreign key references on trials and memberships
create or replace function public.verify_trial_same_gym()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_gym uuid;
begin
  select m.gym_id into v_member_gym
  from public.members m
  where m.id = new.member_id;

  if v_member_gym is null or v_member_gym <> new.gym_id then
    raise exception 'Trial member must belong to the same gym';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_trials_same_gym on public.trials;
create trigger trg_trials_same_gym
  before insert or update on public.trials
  for each row
  execute function public.verify_trial_same_gym();

create or replace function public.verify_membership_same_gym()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_gym uuid;
  v_plan_gym uuid;
  v_prev_gym uuid;
begin
  select m.gym_id into v_member_gym
  from public.members m
  where m.id = new.member_id;

  if v_member_gym is null or v_member_gym <> new.gym_id then
    raise exception 'Membership member must belong to the same gym';
  end if;

  if new.plan_id is not null then
    select p.gym_id into v_plan_gym
    from public.membership_plans p
    where p.id = new.plan_id;

    if v_plan_gym is null or v_plan_gym <> new.gym_id then
      raise exception 'Membership plan must belong to the same gym';
    end if;
  end if;

  if new.renewed_from_id is not null then
    select ms.gym_id into v_prev_gym
    from public.memberships ms
    where ms.id = new.renewed_from_id;

    if v_prev_gym is null or v_prev_gym <> new.gym_id then
      raise exception 'Renewed membership must belong to the same gym';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_memberships_same_gym on public.memberships;
create trigger trg_memberships_same_gym
  before insert or update on public.memberships
  for each row
  execute function public.verify_membership_same_gym();

-- Enable Row Level Security
alter table public.membership_plans enable row level security;
alter table public.trials enable row level security;
alter table public.memberships enable row level security;

-- membership_plans policies
drop policy if exists membership_plans_select_member on public.membership_plans;
create policy membership_plans_select_member
  on public.membership_plans
  for select
  to authenticated
  using (public.is_gym_member(gym_id));

drop policy if exists membership_plans_insert_manager on public.membership_plans;
create policy membership_plans_insert_manager
  on public.membership_plans
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner', 'manager']));

drop policy if exists membership_plans_update_manager on public.membership_plans;
create policy membership_plans_update_manager
  on public.membership_plans
  for update
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager']))
  with check (public.has_gym_role(gym_id, array['owner', 'manager']));

-- trials policies
drop policy if exists trials_select_member on public.trials;
create policy trials_select_member
  on public.trials
  for select
  to authenticated
  using (public.is_gym_member(gym_id));

drop policy if exists trials_insert_staff on public.trials;
create policy trials_insert_staff
  on public.trials
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));

drop policy if exists trials_update_staff on public.trials;
create policy trials_update_staff
  on public.trials
  for update
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']))
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));

-- memberships policies (retained for historical records; no DELETE policy)
drop policy if exists memberships_select_member on public.memberships;
create policy memberships_select_member
  on public.memberships
  for select
  to authenticated
  using (public.is_gym_member(gym_id));

drop policy if exists memberships_insert_staff on public.memberships;
create policy memberships_insert_staff
  on public.memberships
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));

drop policy if exists memberships_update_staff on public.memberships;
create policy memberships_update_staff
  on public.memberships
  for update
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']))
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));
