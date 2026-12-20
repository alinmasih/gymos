'use client';

import * as React from 'react';
import { extractIndianPhoneDigits } from '@/lib/members/normalize';
import { Input } from '@/components/shared/ui/input';
import { cn } from '@/lib/utils';

export interface IndianPhoneInputProps {
  value?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  name?: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}

/**
 * India-only (+91) 10-digit mobile input that enforces numeric input, caps at 10 digits, and auto-prepends +91.
 */
export const IndianPhoneInput = React.forwardRef<
  HTMLInputElement,
  IndianPhoneInputProps
>(
  (
    {
      value,
      onChange,
      onBlur,
      name,
      disabled,
      placeholder = '9876543210',
      className,
    },
    ref,
  ) => {
    const subscriberDigits = extractIndianPhoneDigits({ value });

    function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
      const nextDigits = extractIndianPhoneDigits({
        value: event.target.value,
      });
      onChange(nextDigits ? `+91${nextDigits}` : '');
    }

    return (
      <div className={cn('flex items-center min-w-0', className)}>
        <span className="h-[34px] px-2.5 inline-flex items-center rounded-l-[6px] border border-r-0 border-[#E2E8F0] dark:border-[#303038] bg-[#F8FAFC] dark:bg-[#1C1C21] text-xs font-medium text-[#64748B] dark:text-[#A1A1AA] select-none shrink-0">
          +91
        </span>
        <Input
          ref={ref}
          name={name}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={10}
          disabled={disabled}
          placeholder={placeholder}
          value={subscriberDigits}
          onChange={handleChange}
          onBlur={onBlur}
          className="rounded-l-none tabular-nums"
        />
      </div>
    );
  },
);
IndianPhoneInput.displayName = 'IndianPhoneInput';
