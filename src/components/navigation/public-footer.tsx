import Link from 'next/link';
import { brandConfig } from '@/config/brand';
import { PORTAL_SWITCHER_LINKS, PUBLIC_NAV_LINKS } from '@/config/navigation';
import { BrandWordmark } from '@/components/shared/brand-logo';
import { PWAInstallButton } from '@/components/shared/pwa-install-button';
import { ThemeToggle } from '@/components/theme/theme-toggle';

export function PublicFooter() {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-[#101D3A] text-slate-300 pb-24 md:pb-0">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-4 md:col-span-2">
            <BrandWordmark href="/" tone="light" />
            <p className="max-w-md text-sm leading-relaxed text-slate-300">
              {brandConfig.tagline}
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <span>{brandConfig.country.name}</span>
              <span aria-hidden="true">·</span>
              <span>Currency: {brandConfig.currency.code} ({brandConfig.currency.symbol})</span>
              <span aria-hidden="true">·</span>
              <span>{brandConfig.supportEmail}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <PWAInstallButton variant="dark" />
              <ThemeToggle />
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Platform</h3>
            <ul className="space-y-2 text-sm">
              {PUBLIC_NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-slate-300 transition-colors hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/login" className="text-slate-300 transition-colors hover:text-white">
                  Sign In
                </Link>
              </li>
              <li>
                <Link href="/register" className="text-slate-300 transition-colors hover:text-white">
                  Create Account
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Protected Portals</h3>
            <ul className="space-y-2 text-sm">
              {PORTAL_SWITCHER_LINKS.map((portal) => (
                <li key={portal.href}>
                  <Link href={portal.href} className="text-slate-300 transition-colors hover:text-white">
                    {portal.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>{brandConfig.legalEntityPlaceholder}</p>
          <p>{brandConfig.name} · Nigerian Digital Data &amp; Financial Ledger Platform</p>
        </div>
      </div>
    </footer>
  );
}
