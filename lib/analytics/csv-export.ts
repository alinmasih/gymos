import Papa from 'papaparse';
import {
  deriveMembershipStatus,
  deriveTrialStatus,
} from '@/lib/memberships/lifecycle';
import { toGymLocalDate } from '@/lib/analytics/date-ranges';
import { sanitizeCsvRow } from '@/lib/security/csv';
import type { GymAnalyticsSnapshot } from '@/lib/analytics/metrics';

export type ReportExportType = 'members' | 'revenue' | 'memberships' | 'trials';

/**
 * Converts a gym-scoped analytics snapshot into a downloadable CSV string for the requested report.
 */
export function buildReportCsv({
  type,
  snapshot,
  timezone,
}: {
  type: ReportExportType;
  snapshot: GymAnalyticsSnapshot;
  timezone: string;
}): string {
  const memberMap = new Map(
    snapshot.rawRecords.members.map((m) => [m.id, m]),
  );

  if (type === 'members') {
    const rows = snapshot.rawRecords.members.map((m) =>
      sanitizeCsvRow({
        row: {
          member_code: m.member_code,
          full_name: m.full_name,
          phone: m.phone,
          email: m.email ?? '',
          gender: m.gender ?? '',
          joining_date: m.joining_date,
          status: m.status,
        },
      }),
    );
    return Papa.unparse(rows);
  }

  if (type === 'revenue') {
    const rows = snapshot.rawRecords.transactions
      .filter((tx) => {
        const d = toGymLocalDate({ isoTimestamp: tx.occurred_at, timezone });
        return (
          d >= snapshot.windows.dateFrom && d <= snapshot.windows.dateTo
        );
      })
      .map((tx) =>
        sanitizeCsvRow({
          row: {
            date: toGymLocalDate({ isoTimestamp: tx.occurred_at, timezone }),
            transaction_type: tx.transaction_type,
            amount: tx.amount,
            currency: tx.currency,
            payment_method: tx.payment_method,
            provider_reference: tx.provider_reference ?? '',
            notes: tx.notes ?? '',
          },
        }),
      );
    return Papa.unparse(rows);
  }

  if (type === 'memberships') {
    const rows = snapshot.rawRecords.memberships.map((ms) => {
      const member = memberMap.get(ms.member_id);
      return sanitizeCsvRow({
        row: {
          member_code: member?.member_code ?? '',
          member_name: member?.full_name ?? '',
          plan_name: ms.plan_name_snapshot,
          price: ms.price_snapshot,
          currency: ms.currency_snapshot,
          start_date: ms.start_date,
          end_date: ms.end_date,
          status: deriveMembershipStatus({
            storedStatus: ms.status,
            endDate: ms.end_date,
            today: snapshot.windows.today,
          }),
          is_renewal: ms.renewed_from_id ? 'yes' : 'no',
        },
      });
    });
    return Papa.unparse(rows);
  }

  const rows = snapshot.rawRecords.trials.map((tr) => {
    const member = memberMap.get(tr.member_id);
    return sanitizeCsvRow({
      row: {
        member_code: member?.member_code ?? '',
        member_name: member?.full_name ?? '',
        start_date: tr.start_date,
        end_date: tr.end_date,
        status: deriveTrialStatus({
          storedStatus: tr.status,
          startDate: tr.start_date,
          endDate: tr.end_date,
          today: snapshot.windows.today,
        }),
        notes: tr.notes ?? '',
      },
    });
  });

  return Papa.unparse(rows);
}
