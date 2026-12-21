export type DurationUnit = 'days' | 'weeks' | 'months' | 'years';

export type PlanStatus = 'active' | 'inactive';

export type TrialStatus =
  | 'upcoming'
  | 'active'
  | 'expired'
  | 'converted'
  | 'cancelled';

export type TrialFollowUpStatus =
  | 'none'
  | 'awaiting_response'
  | 'no_response'
  | 'converted'
  | 'declined';

export type MembershipStatus =
  | 'pending_payment'
  | 'active'
  | 'expired'
  | 'cancelled';

export type MembershipActivationMode = 'offline_paid' | 'online_pending';
