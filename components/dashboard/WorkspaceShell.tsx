'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BarChart3Icon,
  BellIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  ChevronsUpDownIcon,
  CircleHelpIcon,
  ClockIcon,
  CreditCardIcon,
  DumbbellIcon,
  LayoutDashboardIcon,
  Loader2Icon,
  LogOutIcon,
  MenuIcon,
  PackageIcon,
  PlusIcon,
  ReceiptIcon,
  SearchIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserCheckIcon,
  UserRoundIcon,
  UsersIcon,
  WebhookIcon,
  XIcon,
  ZapIcon,
} from 'lucide-react';
import { logoutAction } from '@/app/(auth)/actions';
import { switchWorkspaceAction } from '@/app/dashboard/actions';
import type { ActiveTenantContext } from '@/models/tenant';
import { ThemeSwitch } from '@/components/shared/ThemeSwitch';
import { Badge } from '@/components/shared/ui/badge';
import { Button } from '@/components/shared/ui/button';
import { Input } from '@/components/shared/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/shared/ui/dropdown-menu';

interface WorkspaceShellProps {
  tenantContext: ActiveTenantContext;
  activeRoute:
    | 'dashboard'
    | 'members'
    | 'trials'
    | 'memberships'
    | 'plans'
    | 'payments'
    | 'receipts'
    | 'reports'
    | 'staff'
    | 'integrations'
    | 'settings';
  pageTitle: string;
  children: React.ReactNode;
}

const ROLE_LABELS: Record<ActiveTenantContext['activeGym']['role'], string> = {
  owner: 'Owner',
  manager: 'Manager',
  receptionist: 'Receptionist',
};

type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
};

const NAV_GROUPS: Array<{ label: string; items: readonly NavItem[] }> = [
  {
    label: 'MENU',
    items: [
      {
        key: 'dashboard',
        label: 'Dashboard',
        href: '/dashboard',
        icon: LayoutDashboardIcon,
      },
      {
        key: 'members',
        label: 'Members',
        href: '/members',
        icon: UsersIcon,
      },
      {
        key: 'trials',
        label: 'Trials',
        href: '/trials',
        icon: SparklesIcon,
      },
      {
        key: 'memberships',
        label: 'Memberships',
        href: '/memberships',
        icon: UserCheckIcon,
      },
      {
        key: 'plans',
        label: 'Plans',
        href: '/plans',
        icon: PackageIcon,
      },
      {
        key: 'payments',
        label: 'Payments',
        href: '/payments',
        icon: CreditCardIcon,
      },
      {
        key: 'receipts',
        label: 'Receipts',
        href: '/receipts',
        icon: ReceiptIcon,
      },
      {
        key: 'reports',
        label: 'Reports',
        href: '/reports',
        icon: BarChart3Icon,
      },
    ],
  },
  {
    label: 'FEATURES',
    items: [
      {
        key: 'integrations',
        label: 'Integrations',
        href: '/integrations',
        icon: WebhookIcon,
      },
      {
        key: 'staff',
        label: 'Staff',
        href: '/staff',
        icon: ShieldCheckIcon,
      },
    ],
  },
  {
    label: 'TOOLS',
    items: [
      {
        key: 'settings',
        label: 'Settings',
        href: '/settings',
        icon: SettingsIcon,
      },
      {
        key: 'help',
        label: 'Help Center',
        href: '/help',
        icon: CircleHelpIcon,
      },
    ],
  },
];

/**
 * Shared dark-first GymOS application shell implementing the ui.jsonc layout, responsive sidebar, and header.
 */
export function WorkspaceShell({
  tenantContext,
  activeRoute,
  pageTitle,
  children,
}: WorkspaceShellProps) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [showPromoCard, setShowPromoCard] = useState(true);
  const [navSearch, setNavSearch] = useState('');
  const [pendingRoute, setPendingRoute] = useState<string | null>(null);
  const [isSwitching, startTransition] = useTransition();
  const { activeGym, gyms, user } = tenantContext;
  const displayName = user.fullName?.trim() || user.email;

  useEffect(() => {
    setPendingRoute(null);
  }, [activeRoute]);

  function handleWorkspaceSwitch(gymId: string) {
    if (gymId === activeGym.id) {
      return;
    }

    startTransition(async () => {
      const result = await switchWorkspaceAction({ gymId });
      if (result.success) {
        router.refresh();
      }
    });
  }

  function handleSidebarSearchSubmit(event: React.FormEvent) {
    event.preventDefault();
    const query = navSearch.trim();
    if (!query) {
      return;
    }
    setSidebarOpen(false);
    router.push(`/members?search=${encodeURIComponent(query)}`);
  }

  const normalizedQuery = navSearch.trim().toLowerCase();

  return (
    <div className="min-h-screen w-full flex bg-[#F5F6F8] dark:bg-[#101013] text-[#111827] dark:text-[#F8FAFC] overflow-x-hidden">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 md:sticky md:top-0 md:h-screen shrink-0 bg-white dark:bg-[#18181C] border-r border-[#E5E7EB] dark:border-[#292930] transform transition-all duration-200 ease-out flex flex-col ${
          sidebarOpen
            ? 'translate-x-0 w-[260px] shadow-2xl'
            : `-translate-x-full md:translate-x-0 ${
                collapsed ? 'md:w-16' : 'md:w-16 lg:w-[220px] 2xl:w-[240px]'
              }`
        }`}
      >
        <div className="h-[58px] px-3 flex items-center justify-between border-b border-[#F1F2F4] dark:border-[#222228] shrink-0">
          <Link
            href="/dashboard"
            className={`flex items-center gap-2 min-w-0 ${
              collapsed ? 'md:mx-auto' : ''
            }`}
          >
            <div className="w-[22px] h-[22px] rounded-[5px] bg-[#B4E500] dark:bg-[#D0FF24] text-[#101013] flex items-center justify-center shrink-0">
              <DumbbellIcon className="w-3.5 h-3.5" />
            </div>
            <span
              className={`text-[13px] font-semibold tracking-tight truncate ${
                collapsed ? 'hidden' : 'md:hidden lg:inline'
              }`}
            >
              GYMOS
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex h-6 w-6 items-center justify-center rounded text-[#71717A] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#25252B]"
          >
            {collapsed ? (
              <ChevronsRightIcon className="w-3.5 h-3.5" />
            ) : (
              <ChevronsLeftIcon className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            className="md:hidden h-7 w-7 inline-flex items-center justify-center rounded-[6px] text-[#71717A] hover:bg-[#F1F5F9] dark:hover:bg-[#25252B]"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 pt-3 space-y-2.5 shrink-0">
          {/* Workspace Switcher */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                disabled={isSwitching}
                title={activeGym.name}
                className={`w-full h-auto px-2.5 py-1.5 text-left justify-between ${
                  collapsed ? 'md:px-1.5 md:justify-center' : 'md:px-1.5 lg:px-2.5 md:justify-center lg:justify-between'
                }`}
              >
                <div
                  className={`min-w-0 ${
                    collapsed ? 'hidden' : 'md:hidden lg:block'
                  }`}
                >
                  <div className="text-xs font-medium truncate">
                    {activeGym.name}
                  </div>
                  <div className="text-[10px] text-[#64748B] dark:text-[#71717A] truncate">
                    {activeGym.city} · {ROLE_LABELS[activeGym.role]}
                  </div>
                </div>
                {isSwitching ? (
                  <Loader2Icon className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : (
                  <ChevronsUpDownIcon className="w-3.5 h-3.5 shrink-0 opacity-70" />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56" align="start">
              <DropdownMenuLabel>Gym Workspaces</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {gyms.map((gym) => (
                <DropdownMenuItem
                  key={gym.id}
                  onClick={() => handleWorkspaceSwitch(gym.id)}
                  className="flex items-center justify-between cursor-pointer"
                >
                  <span className="truncate">{gym.name}</span>
                  {gym.id === activeGym.id ? (
                    <Badge variant="default" className="ml-2 text-[10px]">
                      Active
                    </Badge>
                  ) : null}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link
                  href="/onboarding"
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  <span>Create new gym</span>
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Sidebar Search */}
          <form
            onSubmit={handleSidebarSearchSubmit}
            className={`relative ${
              collapsed ? 'hidden' : 'md:hidden lg:block'
            }`}
          >
            <SearchIcon className="w-3.5 h-3.5 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={navSearch}
              onChange={(event) => setNavSearch(event.target.value)}
              placeholder="Search anything..."
              aria-label="Search navigation or members"
              className="pl-8 h-[34px] text-[11px]"
            />
          </form>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 px-3 py-2 overflow-y-auto space-y-4">
          {NAV_GROUPS.map((group) => {
            const visibleItems = normalizedQuery
              ? group.items.filter((item) =>
                  item.label.toLowerCase().includes(normalizedQuery),
                )
              : group.items;

            if (visibleItems.length === 0) {
              return null;
            }

            return (
              <div key={group.label}>
                <p
                  className={`px-2 mb-1.5 text-[10px] font-medium tracking-wider text-[#94A3B8] dark:text-[#71717A] ${
                    collapsed ? 'hidden' : 'md:hidden lg:block'
                  }`}
                >
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.key === activeRoute;
                    const isLoadingTarget =
                      pendingRoute === item.key && !isActive;

                    return (
                      <Link
                        key={item.key}
                        href={item.href}
                        title={item.label}
                        onClick={() => {
                          if (!isActive) {
                            setPendingRoute(item.key);
                          }
                          setSidebarOpen(false);
                        }}
                        className={`h-8 px-2.5 rounded-[6px] flex items-center justify-between text-xs transition-colors duration-150 ${
                          collapsed
                            ? 'md:justify-center md:px-0'
                            : 'md:justify-center md:px-0 lg:justify-between lg:px-2.5'
                        } ${
                          isActive
                            ? 'bg-[#F1F5F9] dark:bg-[#25252B] text-[#111827] dark:text-[#F8FAFC] font-medium'
                            : 'text-[#64748B] dark:text-[#A1A1AA] hover:bg-[#F1F5F9] dark:hover:bg-[#25252B] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-[15px] h-[15px] shrink-0 ${
                              isActive
                                ? 'text-[#648400] dark:text-[#D5FF24]'
                                : ''
                            }`}
                          />
                          <span
                            className={`truncate ${
                              collapsed ? 'hidden' : 'md:hidden lg:inline'
                            }`}
                          >
                            {item.label}
                          </span>
                        </span>
                        {isLoadingTarget ? (
                          <Loader2Icon
                            className={`w-3 h-3 animate-spin text-[#D5FF24] shrink-0 ${
                              collapsed ? 'hidden' : 'md:hidden lg:inline'
                            }`}
                          />
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Bottom Workspace Card + Sign Out */}
        <div className="p-3 border-t border-[#F1F2F4] dark:border-[#222228] space-y-2.5 shrink-0">
          {showPromoCard ? (
            <div
              className={`hidden ${
                collapsed ? '' : 'lg:block'
              } rounded-[9px] border border-[#E5E7EB] dark:border-[#292930] bg-[#F8FAFC] dark:bg-[#1C1C21] p-3 space-y-2`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-[#B4E500] dark:bg-[#D0FF24] text-[#101013] flex items-center justify-center shrink-0">
                    <ZapIcon className="w-3 h-3" />
                  </span>
                  <span className="text-xs font-semibold">Automate GymOS</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPromoCard(false)}
                  aria-label="Dismiss card"
                  className="text-[#71717A] hover:text-[#111827] dark:hover:text-[#F8FAFC]"
                >
                  <XIcon className="w-3 h-3" />
                </button>
              </div>
              <p className="text-[11px] leading-snug text-[#64748B] dark:text-[#A1A1AA]">
                Connect n8n & Razorpay webhooks for instant member renewals.
              </p>
              <div className="flex items-center gap-2 pt-0.5">
                <Button size="sm" className="h-7 px-2.5 text-[11px]" asChild>
                  <Link href="/integrations">Configure</Link>
                </Button>
                <Link
                  href="/api/docs"
                  className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] hover:underline"
                >
                  API Docs
                </Link>
              </div>
            </div>
          ) : null}

          <form action={logoutAction}>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              title="Sign out"
              className={`w-full gap-2 ${
                collapsed
                  ? 'md:px-0 md:justify-center'
                  : 'md:px-0 md:justify-center lg:px-3 lg:justify-start'
              }`}
            >
              <LogOutIcon className="w-3.5 h-3.5 shrink-0" />
              <span className={collapsed ? 'hidden' : 'md:hidden lg:inline'}>
                Sign out
              </span>
            </Button>
          </form>
        </div>
      </aside>

      {sidebarOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <header className="sticky top-0 z-30 h-[54px] md:h-[58px] px-3.5 md:px-5 bg-white/95 dark:bg-[#141417]/95 backdrop-blur-md border-b border-[#E5E7EB] dark:border-[#292930] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="md:hidden shrink-0 h-[30px] w-[30px]"
            >
              <MenuIcon className="w-4 h-4" />
            </Button>
            <h1 className="text-[13px] sm:text-sm font-medium tracking-tight truncate">
              {pageTitle}
            </h1>
            <Badge
              variant="secondary"
              className="hidden sm:inline-flex text-[10px] shrink-0"
            >
              {activeGym.name}
            </Badge>
            <Badge
              variant="outline"
              className="hidden lg:inline-flex text-[10px] shrink-0"
            >
              {ROLE_LABELS[activeGym.role]}
            </Badge>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Activity reports"
              title="Activity & Reports"
              className="h-[30px] w-[30px]"
              asChild
            >
              <Link href="/reports">
                <ClockIcon className="w-4 h-4" />
              </Link>
            </Button>

            <Button
              variant="ghost"
              size="icon"
              aria-label="Trials and notifications"
              title="Trials & Renewals"
              className="relative h-[30px] w-[30px]"
              asChild
            >
              <Link href="/trials">
                <BellIcon className="w-4 h-4" />
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#D5FF24]" />
              </Link>
            </Button>

            <ThemeSwitch />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="User profile menu"
                  className="h-[30px] w-[30px]"
                >
                  <UserRoundIcon className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="text-xs font-medium truncate">
                    {displayName}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] truncate">
                    {activeGym.currency} · {activeGym.timezone}
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings" className="cursor-pointer">
                    Gym Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/staff" className="cursor-pointer">
                    Staff & Roles
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <form action={logoutAction} className="w-full">
                    <button
                      type="submit"
                      className="w-full text-left text-[#EF4444] dark:text-[#F87171]"
                    >
                      Sign out
                    </button>
                  </form>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1800px] mx-auto p-3 md:p-4 2xl:p-6 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
