import type { Metadata } from 'next';
import { WifiOff } from 'lucide-react';

import { Logo } from '@/components/brand/logo';

// Shown by public/sw.js when a page can't be loaded because the device is
// offline. It is precached, so keep it static: no data fetching, and plain
// links (it must work even if the page's JavaScript never loads).
export const metadata: Metadata = {
  title: "You're offline",
  robots: { index: false },
};

export const dynamic = 'force-static';

export default function OfflinePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <Logo className="mb-10 h-8 w-auto" />
      <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-primary-subtle">
        <WifiOff className="h-8 w-8 text-accent-foreground" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-bold">You're offline</h1>
      <p className="mt-3 max-w-sm text-muted-foreground">
        Check your connection and try again.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {/* The address bar still shows the page they asked for (the service
            worker answered in its place), so "?" reloads that same page. */}
        <a
          href="?"
          className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
        >
          Try again
        </a>
        <a
          href="/"
          className="inline-flex h-11 items-center rounded-full border px-6 text-sm font-medium hover:bg-accent"
        >
          Home
        </a>
      </div>
    </main>
  );
}
