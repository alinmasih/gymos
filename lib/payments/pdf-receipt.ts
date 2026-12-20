import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { ReceiptSnapshot } from '@/models/payment';

/**
 * Generates an A4 PDF receipt buffer from an immutable receipt snapshot.
 */
export async function generateReceiptPdf({
  receiptNumber,
  issuedAt,
  snapshot,
}: {
  receiptNumber: string;
  issuedAt: string;
  snapshot: ReceiptSnapshot;
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const dark = rgb(0.1, 0.12, 0.16);
  const muted = rgb(0.42, 0.45, 0.5);
  const accent = rgb(0.08, 0.46, 0.35);
  const border = rgb(0.86, 0.88, 0.9);

  let y = 780;
  const left = 50;
  const right = 545;

  // Header
  page.drawText(snapshot.gym_name, {
    x: left,
    y,
    size: 20,
    font: fontBold,
    color: dark,
  });

  page.drawText('PAYMENT RECEIPT', {
    x: right - 140,
    y: y + 2,
    size: 13,
    font: fontBold,
    color: accent,
  });

  y -= 18;
  page.drawText(snapshot.gym_address, {
    x: left,
    y,
    size: 10,
    font: fontRegular,
    color: muted,
  });

  y -= 14;
  page.drawText(`${snapshot.gym_email}  |  ${snapshot.gym_phone}`, {
    x: left,
    y,
    size: 10,
    font: fontRegular,
    color: muted,
  });

  y -= 24;
  page.drawLine({
    start: { x: left, y },
    end: { x: right, y },
    thickness: 1,
    color: border,
  });

  // Receipt Meta
  y -= 26;
  const formattedDate = new Date(issuedAt).toISOString().slice(0, 10);

  page.drawText(`Receipt No: ${receiptNumber}`, {
    x: left,
    y,
    size: 11,
    font: fontBold,
    color: dark,
  });
  page.drawText(`Issued Date: ${formattedDate}`, {
    x: right - 150,
    y,
    size: 11,
    font: fontRegular,
    color: dark,
  });

  // Member Section
  y -= 34;
  page.drawText('BILLED TO', {
    x: left,
    y,
    size: 9,
    font: fontBold,
    color: muted,
  });

  y -= 16;
  page.drawText(snapshot.member_name, {
    x: left,
    y,
    size: 12,
    font: fontBold,
    color: dark,
  });

  y -= 15;
  page.drawText(
    `${snapshot.member_phone}${snapshot.member_email ? `  |  ${snapshot.member_email}` : ''}`,
    {
      x: left,
      y,
      size: 10,
      font: fontRegular,
      color: muted,
    },
  );

  // Payment Summary Table
  y -= 36;
  page.drawLine({
    start: { x: left, y },
    end: { x: right, y },
    thickness: 1,
    color: border,
  });

  y -= 20;
  page.drawText('Description', {
    x: left,
    y,
    size: 10,
    font: fontBold,
    color: muted,
  });
  page.drawText('Amount', {
    x: right - 80,
    y,
    size: 10,
    font: fontBold,
    color: muted,
  });

  y -= 12;
  page.drawLine({
    start: { x: left, y },
    end: { x: right, y },
    thickness: 1,
    color: border,
  });

  y -= 24;
  page.drawText(snapshot.membership_plan, {
    x: left,
    y,
    size: 11,
    font: fontBold,
    color: dark,
  });
  page.drawText(
    `${snapshot.currency} ${snapshot.amount.toFixed(2)}`,
    {
      x: right - 100,
      y,
      size: 11,
      font: fontBold,
      color: dark,
    },
  );

  y -= 34;
  page.drawLine({
    start: { x: left, y },
    end: { x: right, y },
    thickness: 1,
    color: border,
  });

  // Payment Details
  y -= 24;
  const details: Array<[string, string]> = [
    ['Payment Status', snapshot.payment_status.toUpperCase()],
    ['Payment Method', snapshot.payment_method.replace('_', ' ').toUpperCase()],
    ['Payment Reference', snapshot.payment_reference],
  ];

  for (const [label, value] of details) {
    page.drawText(`${label}:`, {
      x: left,
      y,
      size: 10,
      font: fontBold,
      color: muted,
    });
    page.drawText(value, {
      x: left + 130,
      y,
      size: 10,
      font: fontRegular,
      color: dark,
    });
    y -= 18;
  }

  // Footer
  page.drawText('This is a computer-generated immutable receipt issued by GymOS.', {
    x: left,
    y: 60,
    size: 9,
    font: fontRegular,
    color: muted,
  });

  return pdfDoc.save();
}
