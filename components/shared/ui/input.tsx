import * as React from 'react';

import { cn } from '@/lib/utils';

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<'input'>>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          'flex h-[34px] w-full min-w-0 rounded-[6px] border border-[#E2E8F0] dark:border-[#303038] bg-white dark:bg-[#222228] px-2.5 py-1.5 text-sm md:text-xs text-[#111827] dark:text-[#F8FAFC] ring-offset-background file:border-0 file:bg-transparent file:text-xs file:font-medium file:text-foreground placeholder:text-[#94A3B8] dark:placeholder:text-[#71717A] focus-visible:outline-none focus-visible:border-[#A9D900] dark:focus-visible:border-[#D5FF24] focus-visible:ring-2 focus-visible:ring-[#D0FF24]/15 disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';

export { Input };
