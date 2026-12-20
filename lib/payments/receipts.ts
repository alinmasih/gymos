import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json, ReceiptRow } from '@/models/database';
import type { ReceiptSnapshot } from '@/models/payment';

/**
 * Generates an immutable receipt record for a verified payment idempotently.
 */
export async function issueImmutableReceipt({
  supabase,
  gymId,
  paymentId,
  transactionId,
  paymentReference,
}: {
  supabase: SupabaseClient<Database>;
  gymId: string;
  paymentId: string;
  transactionId?: string | null;
  paymentReference?: string | null;
}): Promise<ReceiptRow | null> {
  const { data: existing } = await supabase
    .from('receipts')
    .select('*')
    .eq('payment_id', paymentId)
    .eq('gym_id', gymId)
    .maybeSingle();

  if (existing) {
    return existing;
  }

  const [{ data: gym }, { data: payment }] = await Promise.all([
    supabase
      .from('gyms')
      .select('name, address, city, state, country, email, phone')
      .eq('id', gymId)
      .maybeSingle(),
    supabase
      .from('payments')
      .select('*')
      .eq('id', paymentId)
      .eq('gym_id', gymId)
      .maybeSingle(),
  ]);

  if (!gym || !payment) {
    return null;
  }

  const [{ data: member }, { data: membership }] = await Promise.all([
    supabase
      .from('members')
      .select('full_name, phone, email')
      .eq('id', payment.member_id)
      .eq('gym_id', gymId)
      .maybeSingle(),
    payment.membership_id
      ? supabase
          .from('memberships')
          .select('plan_name_snapshot')
          .eq('id', payment.membership_id)
          .eq('gym_id', gymId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  if (!member) {
    return null;
  }

  const issuedAt = payment.paid_at ?? new Date().toISOString();

  const snapshot: ReceiptSnapshot = {
    gym_name: gym.name,
    gym_address: [gym.address, gym.city, gym.state, gym.country]
      .filter(Boolean)
      .join(', '),
    gym_email: gym.email,
    gym_phone: gym.phone,
    member_name: member.full_name,
    member_phone: member.phone,
    member_email: member.email,
    membership_plan: membership?.plan_name_snapshot ?? 'Custom Payment',
    amount: Number(payment.amount),
    currency: payment.currency,
    payment_method: payment.payment_method,
    payment_reference:
      paymentReference ||
      payment.razorpay_payment_id ||
      payment.razorpay_payment_link_id ||
      payment.id,
    payment_status: payment.payment_status,
    issued_at: issuedAt,
  };

  const { data: created, error } = await supabase
    .from('receipts')
    .insert({
      gym_id: gymId,
      member_id: payment.member_id,
      payment_id: payment.id,
      transaction_id: transactionId ?? null,
      snapshot_data: snapshot as unknown as Json,
      issued_at: issuedAt,
    })
    .select('*')
    .single();

  if (error) {
    // Handle concurrent webhook race gracefully via unique(payment_id)
    const { data: raced } = await supabase
      .from('receipts')
      .select('*')
      .eq('payment_id', paymentId)
      .eq('gym_id', gymId)
      .maybeSingle();
    return raced;
  }

  return created;
}
