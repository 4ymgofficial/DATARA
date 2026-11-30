import Link from 'next/link';
import { Globe, Mail, MessageSquare } from 'lucide-react';
import { brandConfig } from '@/config/brand';
import { BrandWordmark } from '@/components/shared/brand-logo';
import { PWAInstallButton } from '@/components/shared/pwa-install-button';
import { ThemeToggle } from '@/components/theme/theme-toggle';

export function PublicFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-slate-200/80 dark:border-slate-800 bg-[#101D3A] text-slate-300 pb-24 md:pb-0">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        {/* Clean Two-Column Centered Grid */}
        <div className="grid gap-8 md:grid-cols-2 md:items-center">
          {/* Column 1: DATARA Brand Identity, Description & Social/Utility Links */}
          <div className="flex flex-col items-center text-center space-y-3">
            <BrandWordmark href="/" tone="light" />
            <p className="max-w-sm text-xs leading-relaxed text-slate-300">
              {brandConfig.description}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400">
              <span>{brandConfig.country.name} ({brandConfig.currency.code})</span>
              <span aria-hidden="true">·</span>
              <a
                href={`mailto:${brandConfig.supportEmail}`}
                className="transition-colors hover:text-white"
              >
                {brandConfig.supportEmail}
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <Link
                href="/services"
                aria-label="DATARA Web Platform"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition-colors hover:border-[#287BFF]/60 hover:text-white"
              >
                <Globe className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/contact"
                aria-label="Contact DATARA Support"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition-colors hover:border-[#287BFF]/60 hover:text-white"
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href={`mailto:${brandConfig.supportEmail}`}
                aria-label="Email DATARA Support"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition-colors hover:border-[#287BFF]/60 hover:text-white"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
              </a>
              <PWAInstallButton variant="dark" />
              <ThemeToggle />
            </div>
          </div>

          {/* Column 2: Compact Navigation, Services, Support & Legal Links */}
          <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-6 text-center md:border-t-0 md:border-l md:pt-0 md:pl-8">
            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Services
              </h3>
              <ul className="space-y-1.5 text-xs">
                <li>
                  <Link href="/dashboard/buy-data" className="text-slate-200 transition-colors hover:text-white">
                    Mobile Data
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/airtime" className="text-slate-200 transition-colors hover:text-white">
                    Airtime VTU
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/bills" className="text-slate-200 transition-colors hover:text-white">
                    Bills &amp; TV
                  </Link>
                </li>
                <li>
                  <Link href="/services" className="text-slate-200 transition-colors hover:text-white">
                    All Services
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Platform
              </h3>
              <ul className="space-y-1.5 text-xs">
                <li>
                  <Link href="/dashboard" className="text-slate-200 transition-colors hover:text-white">
                    Customer Portal
                  </Link>
                </li>
                <li>
                  <Link href="/reseller" className="text-slate-200 transition-colors hover:text-white">
                    Reseller Portal
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="text-slate-200 transition-colors hover:text-white">
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link href="/register" className="text-slate-200 transition-colors hover:text-white">
                    Get Started
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Support
              </h3>
              <ul className="space-y-1.5 text-xs">
                <li>
                  <Link href="/about" className="text-slate-200 transition-colors hover:text-white">
                    About DATARA
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="text-slate-200 transition-colors hover:text-white">
                    Help &amp; Contact
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/support" className="text-slate-200 transition-colors hover:text-white">
                    Disputes
                  </Link>
                </li>
                <li>
                  <Link href="/about#security" className="text-slate-200 transition-colors hover:text-white">
                    Security &amp; Terms
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Simple Centered Copyright Line */}
        <div className="mt-8 border-t border-white/10 pt-5 text-center text-xs text-slate-400">
          <p>
            © {currentYear} {brandConfig.name} · {brandConfig.legalEntityPlaceholder}. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
