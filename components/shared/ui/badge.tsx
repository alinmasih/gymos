import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-[#B4E500] text-[#111827] dark:bg-[#D5FF24] dark:text-[#101013]',
        secondary:
          'border-transparent bg-[#F1F2F4] text-[#111827] dark:bg-[#222228] dark:text-[#F8FAFC]',
        destructive:
          'border-transparent bg-[#FEE2E2] text-[#B91C1C] dark:bg-[#351517] dark:text-[#F87171]',
        outline:
          'border-[#E5E7EB] dark:border-[#292930] text-[#64748B] dark:text-[#A1A1AA]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
