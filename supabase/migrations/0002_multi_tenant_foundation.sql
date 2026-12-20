-- GymOS Phase 2 Multi-Tenant Foundation Migration:
-- Tables: gyms, gym_members, gym_settings, audit_logs
-- Helpers: is_gym_member, has_gym_role, create_gym_workspace RPC
-- RLS policies enforcing strict gym-level tenant isolation

create table if not exists public.gyms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references public.profiles (id) on delete restrict,
  email text not null,
  phone text not null,
  address text not null,
  city text not null,
  state text not null,
  country text not null default 'India',
  currency text not null default 'INR',
  timezone text not null default 'Asia/Kolkata',
  business_hours jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_gyms_owner_id
  on public.gyms (owner_id);

drop trigger if exists set_gyms_updated_at on public.gyms;
create trigger set_gyms_updated_at
  before update on public.gyms
  for each row
  execute function public.set_updated_at();

create table if not exists public.gym_members (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'receptionist')),
  permissions text[],
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, user_id)
);

create index if not exists idx_gym_members_user_status
  on public.gym_members (user_id, status);

create index if not exists idx_gym_members_gym_status
  on public.gym_members (gym_id, status);

drop trigger if exists set_gym_members_updated_at on public.gym_members;
create trigger set_gym_members_updated_at
  before update on public.gym_members
  for each row
  execute function public.set_updated_at();

create table if not exists public.gym_settings (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  setting_key text not null,
  setting_value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (gym_id, setting_key)
);

create index if not exists idx_gym_settings_gym_id
  on public.gym_settings (gym_id);

drop trigger if exists set_gym_settings_updated_at on public.gym_settings;
create trigger set_gym_settings_updated_at
  before update on public.gym_settings
  for each row
  execute function public.set_updated_at();

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_gym_created
  on public.audit_logs (gym_id, created_at desc);

-- Security-definer RLS helper functions prevent recursive RLS evaluation on gym_members.
create or replace function public.is_gym_member(target_gym_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.gym_members gm
    where gm.gym_id = target_gym_id
      and gm.user_id = (select auth.uid())
      and gm.status = 'active'
  );
$$;

create or replace function public.has_gym_role(target_gym_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.gym_members gm
    where gm.gym_id = target_gym_id
      and gm.user_id = (select auth.uid())
      and gm.status = 'active'
      and gm.role = any (allowed_roles)
  );
$$;

revoke all on function public.is_gym_member(uuid) from public;
grant execute on function public.is_gym_member(uuid) to authenticated;

revoke all on function public.has_gym_role(uuid, text[]) from public;
grant execute on function public.has_gym_role(uuid, text[]) to authenticated;

-- Atomic workspace creation RPC: creates gym, assigns owner membership, seeds defaults, and records audit log.
create or replace function public.create_gym_workspace(
  p_name text,
  p_email text,
  p_phone text,
  p_address text,
  p_city text,
  p_state text,
  p_country text default 'India',
  p_currency text default 'INR',
  p_timezone text default 'Asia/Kolkata',
  p_business_hours jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_user_email text;
  v_user_name text;
  v_gym_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Gym name is required';
  end if;

  if length(trim(coalesce(p_email, ''))) < 3 then
    raise exception 'Gym contact email is required';
  end if;

  select u.email, nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), '')
  into v_user_email, v_user_name
  from auth.users u
  where u.id = v_user_id;

  insert into public.profiles (id, full_name, email)
  values (v_user_id, v_user_name, coalesce(v_user_email, trim(p_email)))
  on conflict (id) do nothing;

  insert into public.gyms (
    name,
    owner_id,
    email,
    phone,
    address,
    city,
    state,
    country,
    currency,
    timezone,
    business_hours
  )
  values (
    trim(p_name),
    v_user_id,
    trim(p_email),
    trim(p_phone),
    trim(p_address),
    trim(p_city),
    trim(p_state),
    coalesce(nullif(trim(p_country), ''), 'India'),
    coalesce(nullif(trim(p_currency), ''), 'INR'),
    coalesce(nullif(trim(p_timezone), ''), 'Asia/Kolkata'),
    coalesce(p_business_hours, '{}'::jsonb)
  )
  returning id into v_gym_id;

  insert into public.gym_members (gym_id, user_id, role, status)
  values (v_gym_id, v_user_id, 'owner', 'active');

  insert into public.gym_settings (gym_id, setting_key, setting_value)
  values (
    v_gym_id,
    'operations',
    jsonb_build_object(
      'trial_default_days', 7,
      'receipt_prefix', 'GYM',
      'renewal_reminder_days', 7
    )
  );

  insert into public.audit_logs (gym_id, user_id, action, entity_type, entity_id, metadata)
  values (
    v_gym_id,
    v_user_id,
    'gym.created',
    'gym',
    v_gym_id::text,
    jsonb_build_object('name', trim(p_name), 'city', trim(p_city))
  );

  return v_gym_id;
end;
$$;

revoke all on function public.create_gym_workspace(text, text, text, text, text, text, text, text, text, jsonb) from public;
grant execute on function public.create_gym_workspace(text, text, text, text, text, text, text, text, text, jsonb) to authenticated;

-- Enable Row Level Security
alter table public.gyms enable row level security;
alter table public.gym_members enable row level security;
alter table public.gym_settings enable row level security;
alter table public.audit_logs enable row level security;

-- gyms policies
drop policy if exists gyms_select_member on public.gyms;
create policy gyms_select_member
  on public.gyms
  for select
  to authenticated
  using (public.is_gym_member(id));

drop policy if exists gyms_update_manager on public.gyms;
create policy gyms_update_manager
  on public.gyms
  for update
  to authenticated
  using (public.has_gym_role(id, array['owner', 'manager']))
  with check (public.has_gym_role(id, array['owner', 'manager']));

-- gym_members policies
drop policy if exists gym_members_select_member on public.gym_members;
create policy gym_members_select_member
  on public.gym_members
  for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_gym_member(gym_id));

drop policy if exists gym_members_insert_owner on public.gym_members;
create policy gym_members_insert_owner
  on public.gym_members
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner']));

drop policy if exists gym_members_update_owner on public.gym_members;
create policy gym_members_update_owner
  on public.gym_members
  for update
  to authenticated
  using (public.has_gym_role(gym_id, array['owner']))
  with check (public.has_gym_role(gym_id, array['owner']));

drop policy if exists gym_members_delete_owner on public.gym_members;
create policy gym_members_delete_owner
  on public.gym_members
  for delete
  to authenticated
  using (public.has_gym_role(gym_id, array['owner']));

-- gym_settings policies
drop policy if exists gym_settings_select_member on public.gym_settings;
create policy gym_settings_select_member
  on public.gym_settings
  for select
  to authenticated
  using (public.is_gym_member(gym_id));

drop policy if exists gym_settings_insert_manager on public.gym_settings;
create policy gym_settings_insert_manager
  on public.gym_settings
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner', 'manager']));

drop policy if exists gym_settings_update_manager on public.gym_settings;
create policy gym_settings_update_manager
  on public.gym_settings
  for update
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager']))
  with check (public.has_gym_role(gym_id, array['owner', 'manager']));

-- audit_logs policies (append-only for authenticated users)
drop policy if exists audit_logs_select_manager on public.audit_logs;
create policy audit_logs_select_manager
  on public.audit_logs
  for select
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager']));

drop policy if exists audit_logs_insert_member on public.audit_logs;
create policy audit_logs_insert_member
  on public.audit_logs
  for insert
  to authenticated
  with check (
    public.is_gym_member(gym_id)
    and (user_id is null or user_id = (select auth.uid()))
  );

-- Allow teammates in the same active gym to read each other's profile info
drop policy if exists profiles_select_same_gym on public.profiles;
create policy profiles_select_same_gym
  on public.profiles
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.gym_members gm_self
      join public.gym_members gm_target
        on gm_self.gym_id = gm_target.gym_id
      where gm_self.user_id = (select auth.uid())
        and gm_self.status = 'active'
        and gm_target.user_id = profiles.id
        and gm_target.status = 'active'
    )
  );
