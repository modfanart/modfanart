'use client';
import { settingsHref } from '@/lib/settings-url';
import { artistHref } from '@/lib/links';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { LogOut, Globe, User, Menu, LayoutDashboard, Settings, ShoppingBag, UserCircle } from 'lucide-react';

import { useAuth } from '@/store/AuthContext';
import { isBrandRole } from '@/lib/marketplace/roles';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import { Button } from '@/components/ui/button';
import { Logo } from '@/components/brand/logo';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { NotificationBell } from '@/components/layouts/notification-dropdown';
import { InstallAppMenuItem } from '@/components/pwa/install-app';

export default function DashboardHeader({ onMenuClick }: { onMenuClick?: () => void }) {
  const router = useRouter();
  const { user, logout } = useAuth();

  const accountSettingsHref = isBrandRole(user?.role?.name) ? '/dashboard/settings' : '/settings';

  const handleLogout = () => {
    logout?.();
    router.push('/login');
  };

  return (
    <header className="w-full border-b bg-background/80 backdrop-blur h-14 flex items-center">
      <div className="flex items-center w-full px-4 gap-4">
        {/* LEFT */}
        <div className="flex items-center gap-2 min-w-[160px]">
          {/* MOBILE MENU BUTTON */}
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={onMenuClick}
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </Button>

          {/* LOGO */}
          <Link href="/dashboard" className="flex items-center gap-2" aria-label="MOD dashboard home">
            <Logo variant="mark" className="h-7 w-auto sm:hidden" />
            <Logo className="h-6 w-auto hidden sm:block" />
            <span className="text-sm text-muted-foreground hidden sm:block">Dashboard</span>
          </Link>
        </div>

        <div className="flex-1" />

        {/* RIGHT */}
        <div className="flex items-center justify-end gap-1 min-w-[120px]">
          {/* D3: notifications were only polled on the public site, never shown */}
          <NotificationBell />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="flex items-center gap-2 px-2">
                <Avatar className="h-8 w-8">
                  <AvatarImage src={user?.avatar_url ?? undefined} />
                  <AvatarFallback>
                    {user?.username?.slice(0, 2).toUpperCase() || <User className="h-4 w-4" />}
                  </AvatarFallback>
                </Avatar>

                <span className="hidden sm:block font-medium">{user?.username}</span>
              </Button>
            </DropdownMenuTrigger>

            {/* D2: used to offer only "Return to Web" and "Logout". */}
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="font-normal">
                <p className="text-sm font-medium truncate">{user?.username}</p>
                <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/dashboard" className="flex items-center gap-2">
                  <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                  Dashboard home
                </Link>
              </DropdownMenuItem>
              {user?.username && (
                <DropdownMenuItem asChild>
                  <Link href={artistHref(user.username)} className="flex items-center gap-2">
                    <UserCircle className="h-4 w-4" aria-hidden="true" />
                    Public profile
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild>
                <Link href={accountSettingsHref} className="flex items-center gap-2">
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={settingsHref('orders')} className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  My orders
                </Link>
              </DropdownMenuItem>
              <InstallAppMenuItem />
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/" className="flex items-center gap-2">
                  <Globe className="h-4 w-4" aria-hidden="true" />
                  Back to MOD site
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={handleLogout}
                className="text-destructive-strong focus:bg-destructive-subtle focus:text-destructive-strong"
              >
                <LogOut className="h-4 w-4 mr-2" aria-hidden="true" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
