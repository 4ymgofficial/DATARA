import type { Metadata, Viewport } from 'next';
import { brandConfig } from '@/config/brand';
import { OfflineIndicator } from '@/components/shared/pwa-install-button';
import { ServiceWorkerRegistration } from '@/components/shared/service-worker-registration';
import { ThemeProvider } from '@/components/theme/theme-provider';
import './globals.css';

export const viewport: Viewport = {
  themeColor: brandConfig.pwa.themeColor,
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: {
    default: `${brandConfig.name} — ${brandConfig.tagline}`,
    template: `%s | ${brandConfig.name}`,
  },
  description: brandConfig.description,
  applicationName: brandConfig.name,
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: brandConfig.shortName,
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: `${brandConfig.name} — ${brandConfig.tagline}`,
    description: brandConfig.description,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${brandConfig.name} — ${brandConfig.tagline}`,
    description: brandConfig.description,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('datara_theme')||localStorage.getItem('project_connect_theme');var d=document.documentElement;if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){d.classList.add('dark');}else{d.classList.remove('dark');}}catch(e){}})();`,
          }}
        />
      </head>
      <body suppressHydrationWarning className="bg-[var(--color-canvas)] text-[var(--color-ink-primary)] transition-colors duration-150">
        <ThemeProvider>
          {children}
          <OfflineIndicator />
          <ServiceWorkerRegistration />
        </ThemeProvider>
      </body>
    </html>
  );
}
