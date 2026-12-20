export type GymRole = 'owner' | 'manager' | 'receptionist';

export type GymMemberStatus = 'active' | 'inactive';

export type GymPermission =
  | 'members:view'
  | 'members:create'
  | 'members:edit'
  | 'trials:manage'
  | 'plans:manage'
  | 'memberships:create'
  | 'payments:initiate'
  | 'payments:view_reports'
  | 'staff:manage'
  | 'settings:manage'
  | 'integrations:manage';

export type BusinessHours = {
  weekdays: string;
  weekends: string;
};

export type OperationalSettings = {
  trial_default_days: number;
  receipt_prefix: string;
  renewal_reminder_days: number;
};

export type GymSummary = {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  country: string;
  currency: string;
  timezone: string;
  businessHours: BusinessHours;
  role: GymRole;
  customPermissions: string[] | null;
};

export type ActiveTenantContext = {
  user: {
    id: string;
    email: string;
    fullName: string | null;
  };
  activeGym: GymSummary;
  gyms: GymSummary[];
};
