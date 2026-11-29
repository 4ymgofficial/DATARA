'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CreditCard,
  Home,
  LayoutDashboard,
  ShieldCheck,
  TrendingUp,
  User,
  Users,
  Wallet,
  Wifi,
} from 'lucide-react';
import { AccountRole } from '@/types/domain';
import { cn } from '@/lib/utils/cn';

export type MobileNavRole = AccountRole | 'GUEST';

interface BottomNavTab {
  readonly label: string;
  readonly href: string;
  readonly matchPrefixes: readonly string[];
  readonly icon: 'home' | 'wifi' | 'wallet' | 'user' | 'dashboard' | 'trending' | 'users' | 'card' | 'shield';
}

function getTabsForRole(role: MobileNavRole): readonly BottomNavTab[] {
  if (role === AccountRole.ADMIN) {
    return [
      { label: 'Home', href: '/', matchPrefixes: ['/'], icon: 'home' },
      { label: 'Console', href: '/admin', matchPrefixes: ['/admin'], icon: 'shield' },
      { label: 'Payments', href: '/admin/payments', matchPrefixes: ['/admin/payments'], icon: 'card' },
      { label: 'Users', href: '/admin/users', matchPrefixes: ['/admin/users', '/admin/resellers'], icon: 'users' },
    ];
  }

  if (role === AccountRole.RESELLER) {
    return [
      { label: 'Home', href: '/', matchPrefixes: ['/'], icon: 'home' },
      { label: 'Buy Data', href: '/reseller/buy-data', matchPrefixes: ['/reseller/buy-data'], icon: 'wifi' },
      { label: 'Earnings', href: '/reseller/earnings', matchPrefixes: ['/reseller/earnings', '/reseller/transactions'], icon: 'trending' },
      { label: 'Portal', href: '/reseller', matchPrefixes: ['/reseller'], icon: 'dashboard' },
    ];
  }

  if (role === AccountRole.CUSTOMER) {
    return [
      { label: 'Home', href: '/', matchPrefixes: ['/'], icon: 'home' },
      { label: 'Buy Data', href: '/dashboard/buy-data', matchPrefixes: ['/dashboard/buy-data'], icon: 'wifi' },
      { label: 'Wallet', href: '/dashboard/wallet', matchPrefixes: ['/dashboard/wallet', '/dashboard/transactions'], icon: 'wallet' },
      { label: 'Me', href: '/dashboard/profile', matchPrefixes: ['/dashboard/profile', '/dashboard'], icon: 'user' },
    ];
  }

  return [
    { label: 'Home', href: '/', matchPrefixes: ['/'], icon: 'home' },
    { label: 'Plans', href: '/services', matchPrefixes: ['/services'], icon: 'wifi' },
    { label: 'Sign In', href: '/login', matchPrefixes: ['/login'], icon: 'user' },
    { label: 'Register', href: '/register', matchPrefixes: ['/register'], icon: 'wallet' },
  ];
}

function renderTabIcon(icon: BottomNavTab['icon'], active: boolean) {
  const cls = cn('h-5 w-5 transition-transform', active ? 'scale-105' : '');
  switch (icon) {
    case 'home':
      return <Home className={cls} aria-hidden="true" />;
    case 'wifi':
      return <Wifi className={cls} aria-hidden="true" />;
    case 'wallet':
      return <Wallet className={cls} aria-hidden="true" />;
    case 'dashboard':
      return <LayoutDashboard className={cls} aria-hidden="true" />;
    case 'trending':
      return <TrendingUp className={cls} aria-hidden="true" />;
    case 'users':
      return <Users className={cls} aria-hidden="true" />;
    case 'card':
      return <CreditCard className={cls} aria-hidden="true" />;
    case 'shield':
      return <ShieldCheck className={cls} aria-hidden="true" />;
    case 'user':
    default:
      return <User className={cls} aria-hidden="true" />;
  }
}

function isTabActive(pathname: string, tab: BottomNavTab): boolean {
  if (tab.href === '/') {
    return pathname === '/';
  }
  if (pathname === tab.href) {
    return true;
  }
  return tab.matchPrefixes.some((prefix) => prefix !== '/' && pathname.startsWith(`${prefix}/`));
}

export function MobileBottomNav({ role }: { role: MobileNavRole }) {
  const pathname = usePathname();
  const tabs = getTabsForRole(role);

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#101D3A]/95 backdrop-blur-md md:hidden pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-4 items-center px-2">
        {tabs.map((tab) => {
          const active = isTabActive(pathname, tab);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#287BFF]',
                active
                  ? 'text-[#287BFF] dark:text-[#60A5FA]'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#101D3A] dark:hover:text-white',
              )}
            >
              {renderTabIcon(tab.icon, active)}
              <span className="leading-none tracking-tight">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
