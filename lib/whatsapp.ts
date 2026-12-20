/**
 * Builds a WhatsApp Click-to-Chat URL (https://wa.me/...) for manual message sharing.
 */
export function buildWhatsAppClickToChatUrl({
  phone,
  message,
}: {
  phone: string;
  message: string;
}): string {
  const rawDigits = phone.replace(/\D/g, '');
  let normalizedDigits = rawDigits;

  if (rawDigits.length === 10 && /^[6-9]\d{9}$/.test(rawDigits)) {
    normalizedDigits = `91${rawDigits}`;
  } else if (rawDigits.length === 11 && rawDigits.startsWith('0')) {
    normalizedDigits = `91${rawDigits.slice(1)}`;
  }

  return `https://wa.me/${normalizedDigits}?text=${encodeURIComponent(message)}`;
}

/**
 * Formats a standard WhatsApp Click-to-Chat message for sharing a Razorpay Payment Link.
 */
export function buildPaymentLinkWhatsAppMessage({
  memberName,
  paymentLink,
  amount,
  currency,
}: {
  memberName: string;
  paymentLink: string;
  amount: number;
  currency: string;
}): string {
  return `Hello ${memberName}, your membership payment of ${currency} ${amount.toLocaleString('en-IN')} is pending. Please complete your payment using this link: ${paymentLink}`;
}

/**
 * Formats a standard WhatsApp Click-to-Chat message for sharing a receipt link.
 */
export function buildReceiptWhatsAppMessage({
  memberName,
  gymName,
  receiptNumber,
  amount,
  currency,
  receiptUrl,
}: {
  memberName: string;
  gymName: string;
  receiptNumber: string;
  amount: number;
  currency: string;
  receiptUrl: string;
}): string {
  return `Hello ${memberName}, thank you for your payment of ${currency} ${amount.toLocaleString('en-IN')} at ${gymName}. Your receipt (${receiptNumber}) is available here: ${receiptUrl}`;
}
