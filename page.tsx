import Link from 'next/link';
import Header from '@/components/shared/Header';
import Footer from '@/components/shared/Footer';
import { Button } from '@/components/shared/ui/button';

export default function Page() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F5F6F8] dark:bg-[#101013] text-[#111827] dark:text-[#F8FAFC] overflow-x-hidden">
      <Header />

      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <section className="w-full max-w-md rounded-[10px] border border-[#E5E7EB] dark:border-[#292930] bg-white dark:bg-[#18181C] p-7 sm:p-9 text-center shadow-sm">
          <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] dark:border-[#292930] bg-[#F8FAFC] dark:bg-[#222228] px-3 py-1 text-[11px] font-medium text-[#64748B] dark:text-[#A1A1AA]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#B4E500] dark:bg-[#D5FF24]" />
            GymOS Workspace
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Welcome to GymOS
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#64748B] dark:text-[#A1A1AA]">
            Sign in to your existing workspace or create a new account to get started.
          </p>

          <div className="mt-8 flex flex-col gap-3">
            <Button size="lg" className="w-full" asChild>
              <Link href="/login">Sign In</Link>
            </Button>
            <Button size="lg" variant="outline" className="w-full" asChild>
              <Link href="/signup">Create an Account</Link>
            </Button>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
