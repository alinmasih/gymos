-- GymOS Phase 9 n8n Automation Follow-up Tracking Migration:
-- Adds trial follow-up tracking (awaiting_response, no_response, etc.),
-- 2-day membership renewal reminder tracking, and 3-day payment reminder tracking.

alter table public.trials
  add column if not exists follow_up_status text not null default 'none'
    check (follow_up_status in ('none', 'awaiting_response', 'no_response', 'converted', 'declined')),
  add column if not exists trial_ended_notified_at timestamptz,
  add column if not exists last_follow_up_at timestamptz,
  add column if not exists follow_up_count integer not null default 0;

create index if not exists idx_trials_gym_follow_up
  on public.trials (gym_id, follow_up_status);

alter table public.memberships
  add column if not exists renewal_reminder_sent_at timestamptz;

create index if not exists idx_memberships_gym_renewal_reminder
  on public.memberships (gym_id, status, end_date, renewal_reminder_sent_at);

alter table public.payments
  add column if not exists last_reminder_sent_at timestamptz,
  add column if not exists reminder_count integer not null default 0;

create index if not exists idx_payments_gym_pending_reminders
  on public.payments (gym_id, payment_status, last_reminder_sent_at);
