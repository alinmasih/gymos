'use client';

import { useState } from 'react';
import Link from 'next/link';
import { DumbbellIcon, MenuIcon, XIcon } from 'lucide-react';
import ThemeSwitch from '@/components/shared/ThemeSwitch';
import { Button } from '@/components/shared/ui/button';
import { cn } from '@/lib/utils';

const NAV_LINKS = [
  { label: 'Features', href: '/#features' },
  { label: 'Workflow', href: '/#workflow' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'FAQ', href: '/#faq' },
];

/**
 * Responsive sticky navigation header for GymOS public marketing and auth pages.
 */
export const Header = ({ className }: { className?: string }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full border-b border-[#E5E7EB] dark:border-[#292930] bg-white/90 dark:bg-[#141417]/90 backdrop-blur-md',
        className,
      )}
    >
      <div className="max-w-7xl mx-auto h-[58px] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-2 shrink-0 focus:outline-none"
        >
          <span className="h-7 w-7 rounded-[6px] bg-[#B4E500] dark:bg-[#D0FF24] text-[#101013] flex items-center justify-center">
            <DumbbellIcon className="h-4 w-4" />
          </span>
          <span className="font-semibold text-sm tracking-tight text-[#111827] dark:text-[#F8FAFC]">
            GYMOS
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#64748B] dark:text-[#A1A1AA]">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="hover:text-[#111827] dark:hover:text-[#F8FAFC] transition-colors"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          <ThemeSwitch />
          <Button variant="ghost" size="sm" asChild>
            <Link href="/login">Sign in</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/signup">Get Started</Link>
          </Button>
        </div>

        <div className="flex md:hidden items-center gap-2">
          <ThemeSwitch />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? (
              <XIcon className="h-4 w-4" />
            ) : (
              <MenuIcon className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="md:hidden border-t border-[#E5E7EB] dark:border-[#292930] bg-white dark:bg-[#18181C] px-4 py-4 space-y-3">
          <nav className="flex flex-col space-y-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 rounded-[6px] text-xs font-medium text-[#111827] dark:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#25252B]"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E5E7EB] dark:border-[#292930]">
            <Button variant="outline" size="sm" asChild>
              <Link href="/login" onClick={() => setMobileOpen(false)}>
                Sign in
              </Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/signup" onClick={() => setMobileOpen(false)}>
                Get Started
              </Link>
            </Button>
          </div>
        </div>
      ) : null}
    </header>
  );
};

export default Header;
