import { Badge } from '@/components/shared/ui/badge';
import type { MemberStatus } from '@/models/member';

const STATUS_STYLE: Record<MemberStatus, { label: string; className: string }> = {
  active: {
    label: 'Active',
    className:
      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  trial: {
    label: 'Trial',
    className:
      'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  expired: {
    label: 'Expired',
    className:
      'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  inactive: {
    label: 'Inactive',
    className:
      'bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30',
  },
  suspended: {
    label: 'Suspended',
    className:
      'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
};

/**
 * Displays a semantic status badge for a gym member.
 */
export function MemberStatusBadge({ status }: { status: MemberStatus }) {
  const style = STATUS_STYLE[status];

  return (
    <Badge variant="outline" className={style.className}>
      {style.label}
    </Badge>
  );
}
