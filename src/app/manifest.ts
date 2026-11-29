import type { MetadataRoute } from 'next';
import { brandConfig } from '@/config/brand';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: brandConfig.name,
    short_name: brandConfig.shortName,
    description: brandConfig.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: brandConfig.pwa.backgroundColor,
    theme_color: brandConfig.pwa.themeColor,
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
