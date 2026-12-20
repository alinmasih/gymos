-- GymOS Phase 3 Member Management Migration:
-- Tables: gym_member_counters, members, member_import_jobs, member_import_errors
-- Triggers: atomic gym-scoped member_code assignment, updated_at
-- RLS policies enforcing strict gym-level tenant isolation

create table if not exists public.gym_member_counters (
  gym_id uuid primary key references public.gyms (id) on delete cascade,
  last_number integer not null default 0
);

alter table public.gym_member_counters enable row level security;

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_code text not null default '',
  full_name text not null,
  phone text not null,
  phone_normalized text,
  email text,
  date_of_birth date,
  gender text check (gender in ('male', 'female', 'other', 'prefer_not_to_say')),
  address text,
  emergency_contact text,
  photo_url text,
  joining_date date not null default current_date,
  status text not null default 'inactive' check (
    status in ('active', 'trial', 'expired', 'inactive', 'suspended')
  ),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, member_code)
);

create index if not exists idx_members_gym_status
  on public.members (gym_id, status);

create index if not exists idx_members_gym_joining
  on public.members (gym_id, joining_date desc);

create index if not exists idx_members_gym_phone_norm
  on public.members (gym_id, phone_normalized);

create index if not exists idx_members_gym_email_lower
  on public.members (gym_id, lower(email));

create or replace function public.assign_member_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next integer;
begin
  if new.member_code is null or length(trim(new.member_code)) = 0 then
    insert into public.gym_member_counters (gym_id, last_number)
    values (new.gym_id, 1)
    on conflict (gym_id)
    do update set last_number = public.gym_member_counters.last_number + 1
    returning last_number into v_next;

    new.member_code := 'MEM-' || lpad(v_next::text, 4, '0');
  end if;

  return new;
end;
$$;

drop trigger if exists set_members_code on public.members;
create trigger set_members_code
  before insert on public.members
  for each row
  execute function public.assign_member_code();

drop trigger if exists set_members_updated_at on public.members;
create trigger set_members_updated_at
  before update on public.members
  for each row
  execute function public.set_updated_at();

create table if not exists public.member_import_jobs (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  original_filename text not null,
  status text not null default 'pending' check (
    status in ('pending', 'processing', 'completed', 'failed')
  ),
  total_rows integer not null default 0,
  imported_rows integer not null default 0,
  duplicate_rows integer not null default 0,
  failed_rows integer not null default 0,
  idempotency_key text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create unique index if not exists idx_member_import_jobs_idempotency
  on public.member_import_jobs (gym_id, idempotency_key)
  where idempotency_key is not null;

create index if not exists idx_member_import_jobs_gym_created
  on public.member_import_jobs (gym_id, created_at desc);

create table if not exists public.member_import_errors (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  import_job_id uuid not null references public.member_import_jobs (id) on delete cascade,
  row_number integer not null,
  original_data jsonb not null default '{}'::jsonb,
  error_reason text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_member_import_errors_job
  on public.member_import_errors (import_job_id, row_number);

-- Enable Row Level Security
alter table public.members enable row level security;
alter table public.member_import_jobs enable row level security;
alter table public.member_import_errors enable row level security;

-- members policies (no DELETE policy to preserve financial and membership history)
drop policy if exists members_select_member on public.members;
create policy members_select_member
  on public.members
  for select
  to authenticated
  using (public.is_gym_member(gym_id));

drop policy if exists members_insert_staff on public.members;
create policy members_insert_staff
  on public.members
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));

drop policy if exists members_update_staff on public.members;
create policy members_update_staff
  on public.members
  for update
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']))
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));

-- member_import_jobs policies
drop policy if exists member_import_jobs_select_member on public.member_import_jobs;
create policy member_import_jobs_select_member
  on public.member_import_jobs
  for select
  to authenticated
  using (public.is_gym_member(gym_id));

drop policy if exists member_import_jobs_insert_staff on public.member_import_jobs;
create policy member_import_jobs_insert_staff
  on public.member_import_jobs
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));

drop policy if exists member_import_jobs_update_staff on public.member_import_jobs;
create policy member_import_jobs_update_staff
  on public.member_import_jobs
  for update
  to authenticated
  using (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']))
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));

-- member_import_errors policies
drop policy if exists member_import_errors_select_member on public.member_import_errors;
create policy member_import_errors_select_member
  on public.member_import_errors
  for select
  to authenticated
  using (public.is_gym_member(gym_id));

drop policy if exists member_import_errors_insert_staff on public.member_import_errors;
create policy member_import_errors_insert_staff
  on public.member_import_errors
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']));
