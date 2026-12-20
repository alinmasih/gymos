-- GymOS Phase 7 Staff Management Migration:
-- Table: staff_invitations
-- Triggers: protect_last_active_gym_owner
-- RPCs: accept_staff_invitation, preview_staff_invitation
-- RLS policies restricting staff invitation management to gym owners

create table if not exists public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  email text not null,
  role text not null check (role in ('manager', 'receptionist')),
  permissions text[],
  invitation_token text not null unique,
  status text not null default 'pending' check (
    status in ('pending', 'accepted', 'revoked', 'expired')
  ),
  invited_by uuid references public.profiles (id) on delete set null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);

create unique index if not exists idx_staff_invitations_pending_email
  on public.staff_invitations (gym_id, lower(email))
  where status = 'pending';

create index if not exists idx_staff_invitations_gym_created
  on public.staff_invitations (gym_id, created_at desc);

-- Prevent demoting or deactivating the last active gym owner
create or replace function public.protect_last_active_gym_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_other_owners integer;
begin
  if old.role = 'owner' and old.status = 'active' then
    if tg_op = 'DELETE' or new.role <> 'owner' or new.status <> 'active' then
      select count(*) into v_other_owners
      from public.gym_members gm
      where gm.gym_id = old.gym_id
        and gm.id <> old.id
        and gm.role = 'owner'
        and gm.status = 'active';

      if v_other_owners = 0 then
        raise exception 'Cannot remove or deactivate the last active gym owner';
      end if;
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_last_owner on public.gym_members;
create trigger trg_protect_last_owner
  before update or delete on public.gym_members
  for each row
  execute function public.protect_last_active_gym_owner();

-- Token-scoped invitation preview for the /invite/[token] landing screen
create or replace function public.preview_staff_invitation(p_token text)
returns table (
  gym_name text,
  invited_email text,
  role text,
  status text,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    g.name as gym_name,
    si.email as invited_email,
    si.role,
    case
      when si.status = 'pending' and si.expires_at <= now() then 'expired'
      else si.status
    end as status,
    si.expires_at
  from public.staff_invitations si
  join public.gyms g on g.id = si.gym_id
  where si.invitation_token = p_token
  limit 1;
$$;

revoke all on function public.preview_staff_invitation(text) from public;
grant execute on function public.preview_staff_invitation(text) to anon, authenticated;

-- Atomic invitation acceptance RPC verifying authenticated user email match
create or replace function public.accept_staff_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_user_email text;
  v_user_name text;
  v_invite public.staff_invitations%rowtype;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select u.email, nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), '')
  into v_user_email, v_user_name
  from auth.users u
  where u.id = v_user_id;

  select * into v_invite
  from public.staff_invitations si
  where si.invitation_token = p_token
  for update;

  if not found then
    raise exception 'Invitation not found';
  end if;

  if v_invite.status <> 'pending' then
    raise exception 'Invitation is no longer pending (status: %)', v_invite.status;
  end if;

  if v_invite.expires_at <= now() then
    update public.staff_invitations
    set status = 'expired'
    where id = v_invite.id;
    raise exception 'Invitation has expired';
  end if;

  if lower(trim(coalesce(v_user_email, ''))) <> lower(trim(v_invite.email)) then
    raise exception 'Signed-in email does not match the invited email address';
  end if;

  insert into public.profiles (id, full_name, email)
  values (v_user_id, v_user_name, coalesce(v_user_email, v_invite.email))
  on conflict (id) do nothing;

  insert into public.gym_members (gym_id, user_id, role, permissions, status)
  values (
    v_invite.gym_id,
    v_user_id,
    v_invite.role,
    v_invite.permissions,
    'active'
  )
  on conflict (gym_id, user_id)
  do update set
    role = excluded.role,
    permissions = excluded.permissions,
    status = 'active';

  update public.staff_invitations
  set status = 'accepted',
      accepted_at = now()
  where id = v_invite.id;

  insert into public.audit_logs (
    gym_id,
    user_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    v_invite.gym_id,
    v_user_id,
    'staff.invitation_accepted',
    'gym_member',
    v_user_id::text,
    jsonb_build_object('role', v_invite.role, 'email', v_invite.email)
  );

  return v_invite.gym_id;
end;
$$;

revoke all on function public.accept_staff_invitation(text) from public;
grant execute on function public.accept_staff_invitation(text) to authenticated;

-- Enable Row Level Security
alter table public.staff_invitations enable row level security;

drop policy if exists staff_invitations_select_owner on public.staff_invitations;
create policy staff_invitations_select_owner
  on public.staff_invitations
  for select
  to authenticated
  using (public.has_gym_role(gym_id, array['owner']));

drop policy if exists staff_invitations_insert_owner on public.staff_invitations;
create policy staff_invitations_insert_owner
  on public.staff_invitations
  for insert
  to authenticated
  with check (public.has_gym_role(gym_id, array['owner']));

drop policy if exists staff_invitations_update_owner on public.staff_invitations;
create policy staff_invitations_update_owner
  on public.staff_invitations
  for update
  to authenticated
  using (public.has_gym_role(gym_id, array['owner']))
  with check (public.has_gym_role(gym_id, array['owner']));
