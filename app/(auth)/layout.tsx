import Link from 'next/link';
import { DumbbellIcon } from 'lucide-react';
import { ThemeSwitch } from '@/components/shared/ThemeSwitch';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F5F6F8] dark:bg-[#101013] text-[#111827] dark:text-[#F8FAFC]">
      <header className="w-full border-b border-[#E5E7EB] dark:border-[#292930] bg-white/90 dark:bg-[#141417]/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[58px] flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold text-sm text-[#111827] dark:text-[#F8FAFC]"
          >
            <span className="h-7 w-7 rounded-[6px] bg-[#B4E500] dark:bg-[#D0FF24] text-[#101013] flex items-center justify-center">
              <DumbbellIcon className="h-4 w-4" />
            </span>
            <span>GYMOS</span>
          </Link>
          <ThemeSwitch />
        </div>
      </header>

      <div className="flex-1 w-full flex items-center justify-center px-4 py-12">
        {children}
      </div>
    </div>
  );
}
