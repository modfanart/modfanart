'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * "Install MOD" support.
 *
 * Chrome/Edge/Android fire `beforeinstallprompt` once, early in the page's
 * life, so it is captured by initPwaInstallCapture() (called from the
 * always-mounted RegisterServiceWorker) and kept here until a menu asks for it.
 * iOS Safari has no prompt API: there we show instructions instead.
 */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

let captureStarted = false;
export function initPwaInstallCapture() {
  if (captureStarted || typeof window === 'undefined') return;
  captureStarted = true;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own button instead of the mini-infobar
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    emit();
  });
}

function isStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    // iOS Safari
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
  const safari = /safari/i.test(ua) && !/crios|fxios|edgios|chrome|android/i.test(ua);
  return ios && safari;
}

type Snapshot = 'prompt' | 'ios' | 'none';
function snapshot(): Snapshot {
  if (installed || isStandalone()) return 'none';
  if (deferred) return 'prompt';
  return isIosSafari() ? 'ios' : 'none';
}

export function usePwaInstall() {
  const mode = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    snapshot,
    () => 'none' as Snapshot
  );

  /** Returns true if the app was installed (prompt mode only). */
  const install = useCallback(async () => {
    if (!deferred) return false;
    const evt = deferred;
    deferred = null; // a prompt can only be used once
    emit();
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    return outcome === 'accepted';
  }, []);

  return { canInstall: mode !== 'none', mode, install };
}
