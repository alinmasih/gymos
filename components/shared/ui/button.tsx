import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center whitespace-nowrap rounded-[6px] text-xs font-semibold ring-offset-background transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D0FF24]/40 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default:
          'bg-[#B4E500] text-[#111827] hover:bg-[#A9D900] dark:bg-[#D5FF24] dark:text-[#101013] dark:hover:bg-[#C8F51A] shadow-xs',
        destructive:
          'bg-[#EF4444] text-white hover:bg-[#DC2626] dark:bg-[#351517] dark:text-[#F87171] dark:border dark:border-[#EF4444]/30 dark:hover:bg-[#491C1F]',
        outline:
          'border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F1F5F9] dark:border-[#292930] dark:bg-[#1C1C21] dark:text-[#F8FAFC] dark:hover:bg-[#25252B]',
        outlinePrimary:
          'border border-[#A9D900] text-[#455C00] hover:bg-[#EDFFC2]/40 dark:border-[#D5FF24]/40 dark:text-[#D5FF24] dark:hover:bg-[#D5FF24]/10',
        outlineSecondary:
          'border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9] dark:border-[#303038] dark:text-[#A1A1AA] dark:hover:bg-[#25252B]',
        primary:
          'bg-[#B4E500] text-[#111827] hover:bg-[#A9D900] dark:bg-[#D5FF24] dark:text-[#101013] dark:hover:bg-[#C8F51A] shadow-xs',
        secondary:
          'border border-[#E5E7EB] bg-[#F8FAFC] text-[#111827] hover:bg-[#F1F5F9] dark:border-[#292930] dark:bg-[#1C1C21] dark:text-[#F8FAFC] dark:hover:bg-[#25252B]',
        ghost:
          'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#111827] dark:text-[#A1A1AA] dark:hover:bg-[#25252B] dark:hover:text-[#F8FAFC]',
        link: 'text-[#648400] dark:text-[#D5FF24] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-3.5 py-2',
        sm: 'h-8 rounded-[6px] px-3 text-xs',
        lg: 'h-10 rounded-[7px] px-5 text-sm',
        xl: 'h-11 rounded-[8px] px-6 text-sm',
        icon: 'h-8 w-8 rounded-[7px]',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
