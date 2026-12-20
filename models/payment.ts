export type PaymentStatus =
  | 'pending'
  | 'successful'
  | 'failed'
  | 'partially_paid'
  | 'refunded'
  | 'cancelled';

export type PaymentMethod =
  | 'razorpay_link'
  | 'cash'
  | 'upi'
  | 'card'
  | 'bank_transfer';

export type PaymentTransactionType = 'payment' | 'partial_payment' | 'refund';

export type ReceiptSnapshot = {
  gym_name: string;
  gym_address: string;
  gym_email: string;
  gym_phone: string;
  member_name: string;
  member_phone: string;
  member_email: string | null;
  membership_plan: string;
  amount: number;
  currency: string;
  payment_method: string;
  payment_reference: string;
  payment_status: string;
  issued_at: string;
};
