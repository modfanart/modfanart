'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

import { useAuth } from '@/store/AuthContext';
import Sidebar from '@/components/layouts/sidebar';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import DashboardHeader from '@/components/dashboard/dashboard-header';
import { getBasePath } from '@/hooks/getBasePath';
import { canOpenDashboardPath } from '@/lib/dashboard-routes';
import { loginWithReturnTo } from '@/lib/auth/redirect';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [sidebarOpen, setSidebarOpen] = useState(false);

  /* =========================================================
     AUTH + ROLE GUARD
  ========================================================= */
  useEffect(() => {
    if (loading) return;

    if (!user) {
      // Send them back here after signing in (login reads ?from=).
      router.replace(loginWithReturnTo(pathname));
      return;
    }

    // Section-level role guard (lib/dashboard-routes.ts). Users can only
    // ever see their own data now (the URL carries no username or brand),
    // so the guard just keeps each role inside the sections it has.
    if (!canOpenDashboardPath(pathname, user.role?.name)) {
      router.replace(getBasePath(user) ?? '/');
    }
  }, [user, loading, pathname, router]);

  if (loading || !user) {
    // D7: skeleton of the shell instead of a bare "Loading..." line.
    return (
      <div className="h-screen flex flex-col" role="status" aria-label="Loading dashboard">
        <div className="h-14 border-b flex items-center gap-3 px-4">
          <Skeleton className="h-7 w-24" />
          <div className="flex-1" />
          <Skeleton className="h-8 w-8 rounded-full" />
        </div>
        <div className="flex flex-1">
          <div className="hidden lg:flex w-72 flex-col gap-2 border-r p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
          <div className="flex-1 space-y-4 p-6">
            <Skeleton className="h-8 w-56" />
            <div className="grid gap-4 sm:grid-cols-3">
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </div>
            <Skeleton className="h-64" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* HEADER */}
      <DashboardHeader onMenuClick={() => setSidebarOpen(true)} />

      <div className="flex flex-1 overflow-hidden">
        {/* DESKTOP SIDEBAR */}
        <div className="hidden lg:flex">
          <Sidebar />
        </div>

        {/* MOBILE SIDEBAR — D6: was a hand-rolled drawer with no close button,
            focus trap or dialog role. Sheet (Radix Dialog) provides all of that,
            plus Esc-to-close and scroll lock. */}
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetContent side="left" className="w-72 p-0 lg:hidden">
            <SheetTitle className="sr-only">Dashboard navigation</SheetTitle>
            <Sidebar onClose={() => setSidebarOpen(false)} />
          </SheetContent>
        </Sheet>

        {/* MAIN */}
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
