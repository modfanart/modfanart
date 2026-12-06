'use client';

import { useEffect } from 'react';
import { initPwaInstallCapture } from './use-pwa-install';

/**
 * Registers public/sw.js (offline page + static/image caching). Production
 * only: in dev a service worker caches hot-reloaded chunks and gets in the way.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    // Catch the one-off install prompt as early as possible (any environment).
    initPwaInstallCapture();
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const register = () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);
  return null;
}
