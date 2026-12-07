'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

import {
  useGetNotificationsQuery,
  useGetUnreadCountQuery,
  useMarkAllAsReadMutation,
  useMarkAsReadMutation,
} from '@/services/api/notifyApi';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/**
 * Notification bell for signed-in users (site nav + dashboard header).
 *
 * Replaces a hover-only dropdown that was never mounted: it could not be
 * opened by tap or keyboard, and the nav polled the unread count without
 * showing it anywhere. Opens on click (Radix Popover: focus-managed, Esc to
 * close). The list is only fetched while open.
 */
export function NotificationBell({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const { data: countData } = useGetUnreadCountQuery(undefined, { pollingInterval: 30000 });
  const { data, isLoading } = useGetNotificationsQuery({ limit: 8 }, { skip: !open });
  const [markAllAsRead, { isLoading: markingAll }] = useMarkAllAsReadMutation();
  const [markAsRead] = useMarkAsReadMutation();

  const unread = countData?.unreadCount ?? 0;
  const notifications = data?.notifications ?? [];
  const badge = unread > 9 ? '9+' : String(unread);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn('relative rounded-full', className)}
          aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
          {unread > 0 && (
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -top-0.5 min-w-[18px] h-[18px] rounded-full bg-primary px-1 text-[11px] font-semibold leading-[18px] text-primary-foreground text-center"
            >
              {badge}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h3 className="font-semibold">Notifications</h3>
          {unread > 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={markingAll}
              onClick={() => markAllAsRead()}
            >
              Mark all read
            </Button>
          )}
        </div>

        <ScrollArea className="max-h-96">
          {isLoading ? (
            <div className="space-y-3 p-4" role="status" aria-label="Loading notifications">
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-full" />
                </div>
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-8 text-center">
              <Bell className="mx-auto mb-3 h-10 w-10 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">You're all caught up</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Contest results, licence requests and orders show up here.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {notifications.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => !n.read_at && markAsRead(n.id)}
                    className={cn(
                      'w-full px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none',
                      !n.read_at && 'bg-primary-subtle/60'
                    )}
                  >
                    <div className="flex items-start gap-2">
                      {!n.read_at && (
                        <span
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                          aria-label="Unread"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-medium">{n.title}</div>
                        {n.body && (
                          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{n.body}</p>
                        )}
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                        </p>
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>

        {/* There is no /notifications page (it redirects to /settings), so
            point straight at the preferences instead of a dead "View all". */}
        <div className="border-t p-2">
          <Button variant="ghost" size="sm" className="w-full" asChild>
            <Link href="/settings" onClick={() => setOpen(false)}>
              Notification settings
            </Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
