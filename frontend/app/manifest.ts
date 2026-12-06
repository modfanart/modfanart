import type { MetadataRoute } from 'next';

// Web app manifest — served at /manifest.webmanifest and linked from every page
// by Next automatically. This (plus icons and theme-color in layout.tsx) is
// what makes the site installable. Offline support (service worker) is Sprint 2.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'MOD Fan Official',
    short_name: 'MOD',
    description:
      'Submit fan art to official brand contests, license your work and shop licensed merch.',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#9747ff', // brand purple, = --primary
    categories: ['entertainment', 'shopping', 'lifestyle'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Open contests',
        short_name: 'Contests',
        url: '/explore/contests?source=pwa',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Submit artwork',
        short_name: 'Submit',
        url: '/dashboard/artworks/new?source=pwa',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Dashboard',
        url: '/dashboard?source=pwa',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Marketplace',
        short_name: 'Shop',
        url: '/marketplace?source=pwa',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
    ],
  };
}
