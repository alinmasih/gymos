export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ProfileRow = {
  id: string;
  full_name: string | null;
  email: string;
  phone: string | null;
  created_at: string;
  updated_at: string;
};

export type ProfileInsert = {
  id: string;
  full_name?: string | null;
  email: string;
  phone?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type ProfileUpdate = {
  full_name?: string | null;
  email?: string;
  phone?: string | null;
  updated_at?: string;
};

export type GymRow = {
  id: string;
  name: string;
  owner_id: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  country: string;
  currency: string;
  timezone: string;
  business_hours: Json;
  created_at: string;
  updated_at: string;
};

export type GymInsert = {
  id?: string;
  name: string;
  owner_id: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  country?: string;
  currency?: string;
  timezone?: string;
  business_hours?: Json;
  created_at?: string;
  updated_at?: string;
};

export type GymUpdate = {
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  currency?: string;
  timezone?: string;
  business_hours?: Json;
  updated_at?: string;
};

export type GymMemberRow = {
  id: string;
  gym_id: string;
  user_id: string;
  role: 'owner' | 'manager' | 'receptionist';
  permissions: string[] | null;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
};

export type GymMemberInsert = {
  id?: string;
  gym_id: string;
  user_id: string;
  role: 'owner' | 'manager' | 'receptionist';
  permissions?: string[] | null;
  status?: 'active' | 'inactive';
  created_at?: string;
  updated_at?: string;
};

export type GymMemberUpdate = {
  role?: 'owner' | 'manager' | 'receptionist';
  permissions?: string[] | null;
  status?: 'active' | 'inactive';
  updated_at?: string;
};

export type GymSettingRow = {
  id: string;
  gym_id: string;
  setting_key: string;
  setting_value: Json;
  updated_at: string;
};

export type GymSettingInsert = {
  id?: string;
  gym_id: string;
  setting_key: string;
  setting_value: Json;
  updated_at?: string;
};

export type GymSettingUpdate = {
  setting_value?: Json;
  updated_at?: string;
};

export type AuditLogRow = {
  id: string;
  gym_id: string;
  user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Json;
  created_at: string;
};

export type AuditLogInsert = {
  id?: string;
  gym_id: string;
  user_id?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  metadata?: Json;
  created_at?: string;
};

export type MemberRow = {
  id: string;
  gym_id: string;
  member_code: string;
  full_name: string;
  phone: string;
  phone_normalized: string | null;
  email: string | null;
  date_of_birth: string | null;
  gender: 'male' | 'female' | 'other' | 'prefer_not_to_say' | null;
  address: string | null;
  emergency_contact: string | null;
  photo_url: string | null;
  joining_date: string;
  status: 'active' | 'trial' | 'expired' | 'inactive' | 'suspended';
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type MemberInsert = {
  id?: string;
  gym_id: string;
  member_code?: string;
  full_name: string;
  phone: string;
  phone_normalized?: string | null;
  email?: string | null;
  date_of_birth?: string | null;
  gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say' | null;
  address?: string | null;
  emergency_contact?: string | null;
  photo_url?: string | null;
  joining_date?: string;
  status?: 'active' | 'trial' | 'expired' | 'inactive' | 'suspended';
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type MemberUpdate = {
  full_name?: string;
  phone?: string;
  phone_normalized?: string | null;
  email?: string | null;
  date_of_birth?: string | null;
  gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say' | null;
  address?: string | null;
  emergency_contact?: string | null;
  photo_url?: string | null;
  joining_date?: string;
  status?: 'active' | 'trial' | 'expired' | 'inactive' | 'suspended';
  updated_at?: string;
};

export type MemberImportJobRow = {
  id: string;
  gym_id: string;
  created_by: string | null;
  original_filename: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  total_rows: number;
  imported_rows: number;
  duplicate_rows: number;
  failed_rows: number;
  idempotency_key: string | null;
  created_at: string;
  completed_at: string | null;
};

export type MemberImportJobInsert = {
  id?: string;
  gym_id: string;
  created_by?: string | null;
  original_filename: string;
  status?: 'pending' | 'processing' | 'completed' | 'failed';
  total_rows?: number;
  imported_rows?: number;
  duplicate_rows?: number;
  failed_rows?: number;
  idempotency_key?: string | null;
  created_at?: string;
  completed_at?: string | null;
};

export type MemberImportJobUpdate = {
  status?: 'pending' | 'processing' | 'completed' | 'failed';
  total_rows?: number;
  imported_rows?: number;
  duplicate_rows?: number;
  failed_rows?: number;
  completed_at?: string | null;
};

export type MemberImportErrorRow = {
  id: string;
  gym_id: string;
  import_job_id: string;
  row_number: number;
  original_data: Json;
  error_reason: string;
  created_at: string;
};

export type MemberImportErrorInsert = {
  id?: string;
  gym_id: string;
  import_job_id: string;
  row_number: number;
  original_data: Json;
  error_reason: string;
  created_at?: string;
};

export type MembershipPlanRow = {
  id: string;
  gym_id: string;
  name: string;
  description: string | null;
  duration: number;
  duration_unit: 'days' | 'weeks' | 'months' | 'years';
  price: number;
  currency: string;
  features: string[];
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
};

export type MembershipPlanInsert = {
  id?: string;
  gym_id: string;
  name: string;
  description?: string | null;
  duration: number;
  duration_unit: 'days' | 'weeks' | 'months' | 'years';
  price: number;
  currency?: string;
  features?: string[];
  status?: 'active' | 'inactive';
  created_at?: string;
  updated_at?: string;
};

export type MembershipPlanUpdate = {
  name?: string;
  description?: string | null;
  duration?: number;
  duration_unit?: 'days' | 'weeks' | 'months' | 'years';
  price?: number;
  currency?: string;
  features?: string[];
  status?: 'active' | 'inactive';
  updated_at?: string;
};

export type TrialRow = {
  id: string;
  gym_id: string;
  member_id: string;
  start_date: string;
  end_date: string;
  status: 'upcoming' | 'active' | 'expired' | 'converted' | 'cancelled';
  notes: string | null;
  converted_membership_id: string | null;
  follow_up_status:
    | 'none'
    | 'awaiting_response'
    | 'no_response'
    | 'converted'
    | 'declined';
  trial_ended_notified_at: string | null;
  last_follow_up_at: string | null;
  follow_up_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type TrialInsert = {
  id?: string;
  gym_id: string;
  member_id: string;
  start_date: string;
  end_date: string;
  status?: 'upcoming' | 'active' | 'expired' | 'converted' | 'cancelled';
  notes?: string | null;
  converted_membership_id?: string | null;
  follow_up_status?:
    | 'none'
    | 'awaiting_response'
    | 'no_response'
    | 'converted'
    | 'declined';
  trial_ended_notified_at?: string | null;
  last_follow_up_at?: string | null;
  follow_up_count?: number;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type TrialUpdate = {
  start_date?: string;
  end_date?: string;
  status?: 'upcoming' | 'active' | 'expired' | 'converted' | 'cancelled';
  notes?: string | null;
  converted_membership_id?: string | null;
  follow_up_status?:
    | 'none'
    | 'awaiting_response'
    | 'no_response'
    | 'converted'
    | 'declined';
  trial_ended_notified_at?: string | null;
  last_follow_up_at?: string | null;
  follow_up_count?: number;
  updated_at?: string;
};

export type MembershipRow = {
  id: string;
  gym_id: string;
  member_id: string;
  plan_id: string | null;
  plan_name_snapshot: string;
  price_snapshot: number;
  currency_snapshot: string;
  duration_snapshot: number;
  duration_unit_snapshot: 'days' | 'weeks' | 'months' | 'years';
  start_date: string;
  end_date: string;
  status: 'pending_payment' | 'active' | 'expired' | 'cancelled';
  activation_mode: 'offline_paid' | 'online_pending';
  renewed_from_id: string | null;
  renewal_reminder_sent_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type MembershipInsert = {
  id?: string;
  gym_id: string;
  member_id: string;
  plan_id?: string | null;
  plan_name_snapshot: string;
  price_snapshot: number;
  currency_snapshot?: string;
  duration_snapshot: number;
  duration_unit_snapshot: 'days' | 'weeks' | 'months' | 'years';
  start_date: string;
  end_date: string;
  status?: 'pending_payment' | 'active' | 'expired' | 'cancelled';
  activation_mode?: 'offline_paid' | 'online_pending';
  renewed_from_id?: string | null;
  renewal_reminder_sent_at?: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type MembershipUpdate = {
  start_date?: string;
  end_date?: string;
  status?: 'pending_payment' | 'active' | 'expired' | 'cancelled';
  renewal_reminder_sent_at?: string | null;
  updated_at?: string;
};

export type GymPaymentAccountRow = {
  id: string;
  gym_id: string;
  provider: string;
  account_mode: 'platform_test' | 'connected_account';
  razorpay_account_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type PaymentRow = {
  id: string;
  gym_id: string;
  member_id: string;
  membership_id: string | null;
  amount: number;
  paid_amount: number;
  currency: string;
  payment_status:
    | 'pending'
    | 'successful'
    | 'failed'
    | 'partially_paid'
    | 'refunded'
    | 'cancelled';
  payment_method:
    | 'razorpay_link'
    | 'cash'
    | 'upi'
    | 'card'
    | 'bank_transfer';
  razorpay_payment_link_id: string | null;
  razorpay_payment_link_url: string | null;
  razorpay_payment_id: string | null;
  notes: string | null;
  last_reminder_sent_at: string | null;
  reminder_count: number;
  created_by: string | null;
  created_at: string;
  paid_at: string | null;
  updated_at: string;
};

export type PaymentInsert = {
  id?: string;
  gym_id: string;
  member_id: string;
  membership_id?: string | null;
  amount: number;
  paid_amount?: number;
  currency?: string;
  payment_status?:
    | 'pending'
    | 'successful'
    | 'failed'
    | 'partially_paid'
    | 'refunded'
    | 'cancelled';
  payment_method?:
    | 'razorpay_link'
    | 'cash'
    | 'upi'
    | 'card'
    | 'bank_transfer';
  razorpay_payment_link_id?: string | null;
  razorpay_payment_link_url?: string | null;
  razorpay_payment_id?: string | null;
  notes?: string | null;
  last_reminder_sent_at?: string | null;
  reminder_count?: number;
  created_by?: string | null;
  created_at?: string;
  paid_at?: string | null;
  updated_at?: string;
};

export type PaymentUpdate = {
  paid_amount?: number;
  payment_status?:
    | 'pending'
    | 'successful'
    | 'failed'
    | 'partially_paid'
    | 'refunded'
    | 'cancelled';
  razorpay_payment_link_id?: string | null;
  razorpay_payment_link_url?: string | null;
  razorpay_payment_id?: string | null;
  notes?: string | null;
  last_reminder_sent_at?: string | null;
  reminder_count?: number;
  paid_at?: string | null;
  updated_at?: string;
};

export type PaymentTransactionRow = {
  id: string;
  gym_id: string;
  payment_id: string;
  transaction_type: 'payment' | 'partial_payment' | 'refund';
  amount: number;
  currency: string;
  payment_method: string;
  provider_reference: string | null;
  notes: string | null;
  recorded_by: string | null;
  occurred_at: string;
  created_at: string;
};

export type PaymentTransactionInsert = {
  id?: string;
  gym_id: string;
  payment_id: string;
  transaction_type: 'payment' | 'partial_payment' | 'refund';
  amount: number;
  currency?: string;
  payment_method: string;
  provider_reference?: string | null;
  notes?: string | null;
  recorded_by?: string | null;
  occurred_at?: string;
  created_at?: string;
};

export type ReceiptRow = {
  id: string;
  gym_id: string;
  member_id: string;
  payment_id: string;
  transaction_id: string | null;
  receipt_number: string;
  snapshot_data: Json;
  issued_at: string;
};

export type ReceiptInsert = {
  id?: string;
  gym_id: string;
  member_id: string;
  payment_id: string;
  transaction_id?: string | null;
  receipt_number?: string;
  snapshot_data: Json;
  issued_at?: string;
};

export type WebhookEventRow = {
  id: string;
  provider: string;
  event_id: string;
  event_type: string;
  gym_id: string | null;
  payload_hash: string | null;
  processing_status: 'received' | 'processed' | 'ignored' | 'failed';
  error_message: string | null;
  received_at: string;
  processed_at: string | null;
};

export type WebhookEventInsert = {
  id?: string;
  provider: string;
  event_id: string;
  event_type: string;
  gym_id?: string | null;
  payload_hash?: string | null;
  processing_status?: 'received' | 'processed' | 'ignored' | 'failed';
  error_message?: string | null;
  received_at?: string;
  processed_at?: string | null;
};

export type WebhookEventUpdate = {
  gym_id?: string | null;
  processing_status?: 'received' | 'processed' | 'ignored' | 'failed';
  error_message?: string | null;
  processed_at?: string | null;
};

export type StaffInvitationRow = {
  id: string;
  gym_id: string;
  email: string;
  role: 'manager' | 'receptionist';
  permissions: string[] | null;
  invitation_token: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  invited_by: string | null;
  expires_at: string;
  created_at: string;
  accepted_at: string | null;
};

export type StaffInvitationInsert = {
  id?: string;
  gym_id: string;
  email: string;
  role: 'manager' | 'receptionist';
  permissions?: string[] | null;
  invitation_token: string;
  status?: 'pending' | 'accepted' | 'revoked' | 'expired';
  invited_by?: string | null;
  expires_at: string;
  created_at?: string;
  accepted_at?: string | null;
};

export type StaffInvitationUpdate = {
  status?: 'pending' | 'accepted' | 'revoked' | 'expired';
  accepted_at?: string | null;
};

export type AutomationWebhookRow = {
  id: string;
  gym_id: string;
  name: string;
  endpoint_url: string;
  secret: string;
  subscribed_events: string[];
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AutomationWebhookInsert = {
  id?: string;
  gym_id: string;
  name?: string;
  endpoint_url: string;
  secret: string;
  subscribed_events: string[];
  is_active?: boolean;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type AutomationWebhookUpdate = {
  name?: string;
  endpoint_url?: string;
  secret?: string;
  subscribed_events?: string[];
  is_active?: boolean;
  updated_at?: string;
};

export type AutomationWebhookDeliveryRow = {
  id: string;
  gym_id: string;
  webhook_id: string;
  event_type: string;
  event_id: string;
  payload: Json;
  delivery_status: 'pending' | 'delivered' | 'failed';
  attempt_count: number;
  response_status: number | null;
  response_body: string | null;
  error_message: string | null;
  last_attempted_at: string | null;
  next_retry_at: string | null;
  created_at: string;
};

export type AutomationWebhookDeliveryInsert = {
  id?: string;
  gym_id: string;
  webhook_id: string;
  event_type: string;
  event_id: string;
  payload: Json;
  delivery_status?: 'pending' | 'delivered' | 'failed';
  attempt_count?: number;
  response_status?: number | null;
  response_body?: string | null;
  error_message?: string | null;
  last_attempted_at?: string | null;
  next_retry_at?: string | null;
  created_at?: string;
};

export type AutomationWebhookDeliveryUpdate = {
  delivery_status?: 'pending' | 'delivered' | 'failed';
  attempt_count?: number;
  response_status?: number | null;
  response_body?: string | null;
  error_message?: string | null;
  last_attempted_at?: string | null;
  next_retry_at?: string | null;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      gyms: {
        Row: GymRow;
        Insert: GymInsert;
        Update: GymUpdate;
        Relationships: [];
      };
      gym_members: {
        Row: GymMemberRow;
        Insert: GymMemberInsert;
        Update: GymMemberUpdate;
        Relationships: [
          {
            foreignKeyName: 'gym_members_gym_id_fkey';
            columns: ['gym_id'];
            isOneToOne: false;
            referencedRelation: 'gyms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'gym_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      gym_settings: {
        Row: GymSettingRow;
        Insert: GymSettingInsert;
        Update: GymSettingUpdate;
        Relationships: [];
      };
      audit_logs: {
        Row: AuditLogRow;
        Insert: AuditLogInsert;
        Update: never;
        Relationships: [];
      };
      members: {
        Row: MemberRow;
        Insert: MemberInsert;
        Update: MemberUpdate;
        Relationships: [];
      };
      member_import_jobs: {
        Row: MemberImportJobRow;
        Insert: MemberImportJobInsert;
        Update: MemberImportJobUpdate;
        Relationships: [];
      };
      member_import_errors: {
        Row: MemberImportErrorRow;
        Insert: MemberImportErrorInsert;
        Update: never;
        Relationships: [];
      };
      membership_plans: {
        Row: MembershipPlanRow;
        Insert: MembershipPlanInsert;
        Update: MembershipPlanUpdate;
        Relationships: [];
      };
      trials: {
        Row: TrialRow;
        Insert: TrialInsert;
        Update: TrialUpdate;
        Relationships: [
          {
            foreignKeyName: 'trials_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      memberships: {
        Row: MembershipRow;
        Insert: MembershipInsert;
        Update: MembershipUpdate;
        Relationships: [
          {
            foreignKeyName: 'memberships_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'memberships_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'membership_plans';
            referencedColumns: ['id'];
          },
        ];
      };
      gym_payment_accounts: {
        Row: GymPaymentAccountRow;
        Insert: Partial<GymPaymentAccountRow> & { gym_id: string };
        Update: Partial<GymPaymentAccountRow>;
        Relationships: [];
      };
      payments: {
        Row: PaymentRow;
        Insert: PaymentInsert;
        Update: PaymentUpdate;
        Relationships: [
          {
            foreignKeyName: 'payments_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payments_membership_id_fkey';
            columns: ['membership_id'];
            isOneToOne: false;
            referencedRelation: 'memberships';
            referencedColumns: ['id'];
          },
        ];
      };
      payment_transactions: {
        Row: PaymentTransactionRow;
        Insert: PaymentTransactionInsert;
        Update: never;
        Relationships: [];
      };
      receipts: {
        Row: ReceiptRow;
        Insert: ReceiptInsert;
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'receipts_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'receipts_payment_id_fkey';
            columns: ['payment_id'];
            isOneToOne: true;
            referencedRelation: 'payments';
            referencedColumns: ['id'];
          },
        ];
      };
      webhook_events: {
        Row: WebhookEventRow;
        Insert: WebhookEventInsert;
        Update: WebhookEventUpdate;
        Relationships: [];
      };
      staff_invitations: {
        Row: StaffInvitationRow;
        Insert: StaffInvitationInsert;
        Update: StaffInvitationUpdate;
        Relationships: [];
      };
      automation_webhooks: {
        Row: AutomationWebhookRow;
        Insert: AutomationWebhookInsert;
        Update: AutomationWebhookUpdate;
        Relationships: [];
      };
      automation_webhook_deliveries: {
        Row: AutomationWebhookDeliveryRow;
        Insert: AutomationWebhookDeliveryInsert;
        Update: AutomationWebhookDeliveryUpdate;
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_gym_member: {
        Args: {
          target_gym_id: string;
        };
        Returns: boolean;
      };
      has_gym_role: {
        Args: {
          target_gym_id: string;
          allowed_roles: string[];
        };
        Returns: boolean;
      };
      create_gym_workspace: {
        Args: {
          p_name: string;
          p_email: string;
          p_phone: string;
          p_address: string;
          p_city: string;
          p_state: string;
          p_country?: string;
          p_currency?: string;
          p_timezone?: string;
          p_business_hours?: Json;
        };
        Returns: string;
      };
      preview_staff_invitation: {
        Args: {
          p_token: string;
        };
        Returns: Array<{
          gym_name: string;
          invited_email: string;
          role: 'manager' | 'receptionist';
          status: 'pending' | 'accepted' | 'revoked' | 'expired';
          expires_at: string;
        }>;
      };
      accept_staff_invitation: {
        Args: {
          p_token: string;
        };
        Returns: string;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
