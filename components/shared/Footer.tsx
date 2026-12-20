import Link from 'next/link';
import { DumbbellIcon } from 'lucide-react';

const FOOTER_COLUMNS = [
  {
    title: 'Product',
    links: [
      { label: 'Features', href: '/#features' },
      { label: 'Workflow', href: '/#workflow' },
      { label: 'Pricing', href: '/pricing' },
      { label: 'FAQ', href: '/#faq' },
    ],
  },
  {
    title: 'Workspace',
    links: [
      { label: 'Create Account', href: '/signup' },
      { label: 'Sign In', href: '/login' },
      { label: 'Dashboard', href: '/dashboard' },
      { label: 'API Docs', href: '/api/docs' },
    ],
  },
  {
    title: 'Support',
    links: [
      { label: 'Help Center', href: '/help' },
      { label: 'Security', href: '/security' },
      { label: 'System Status', href: '/status' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Terms of Service', href: '/terms' },
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Cookie Policy', href: '/cookies' },
    ],
  },
];

/**
 * Responsive marketing footer aligned with the ui.jsonc dark-first theme.
 */
export const Footer = ({ className }: { className?: string }) => {
  return (
    <footer
      className={`border-t border-[#E5E7EB] dark:border-[#292930] bg-white dark:bg-[#141417] ${className ?? ''}`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2 space-y-3">
            <Link href="/" className="inline-flex items-center gap-2">
              <span className="h-7 w-7 rounded-[6px] bg-[#B4E500] dark:bg-[#D0FF24] text-[#101013] flex items-center justify-center">
                <DumbbellIcon className="h-4 w-4" />
              </span>
              <span className="font-semibold text-sm text-[#111827] dark:text-[#F8FAFC]">
                GYMOS
              </span>
            </Link>
            <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] max-w-xs leading-relaxed">
              Multi-tenant Gym Management SaaS for modern fitness clubs —
              members, trials, plans, Razorpay links, and n8n automations.
            </p>
          </div>

          {FOOTER_COLUMNS.map((col) => (
            <div key={col.title} className="space-y-3">
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] dark:text-[#71717A]">
                {col.title}
              </h3>
              <ul className="space-y-2">
                {col.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-xs text-[#64748B] dark:text-[#A1A1AA] hover:text-[#111827] dark:hover:text-[#F8FAFC] transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 pt-6 border-t border-[#E5E7EB] dark:border-[#222228] flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[#64748B] dark:text-[#71717A]">
          <p>© {new Date().getFullYear()} GymOS. All rights reserved.</p>
          <p>Dark-first multi-tenant fitness operations.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
