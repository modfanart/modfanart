'use client';

import { Bell, BellRing } from 'lucide-react';

import { Button, type ButtonProps } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { useAuth } from '@/store/AuthContext';
import {
  useAddContestInterestMutation,
  useGetMyContestInterestsQuery,
  useRemoveContestInterestMutation,
} from '@/services/api/contestsApi';
import { useRequireSignIn } from '@/components/content/use-require-sign-in';

/**
 * "Notify me" for an upcoming contest. Reads the user's follows itself unless
 * the parent already knows (`interested`), so lists don't query per row.
 */
export function NotifyMeButton({
  contestId,
  contestTitle,
  interested: interestedProp,
  size = 'sm',
  className,
  label = 'Notify me',
}: {
  contestId: string;
  contestTitle: string;
  interested?: boolean;
  size?: ButtonProps['size'];
  className?: string;
  label?: string;
}) {
  const { user } = useAuth();
  const requireSignIn = useRequireSignIn();
  const { data } = useGetMyContestInterestsQuery(undefined, {
    skip: !user || interestedProp !== undefined,
  });
  const interested = interestedProp ?? (data?.contest_ids ?? []).includes(contestId);
  const [add, { isLoading: adding }] = useAddContestInterestMutation();
  const [remove, { isLoading: removing }] = useRemoveContestInterestMutation();

  const toggle = () =>
    requireSignIn(async () => {
      try {
        if (interested) {
          await remove(contestId).unwrap();
          toast({ title: "You won't be notified" });
        } else {
          await add(contestId).unwrap();
          toast({ title: "We'll let you know", description: `You'll get a notification when ${contestTitle} opens.` });
        }
      } catch (err: any) {
        toast({
          title: err?.data?.code === 'NOT_UPCOMING' ? 'This contest is already open — go enter it' : "Couldn't save. Try again.",
          variant: 'destructive',
        });
      }
    });

  return (
    <Button
      size={size}
      variant={interested ? 'secondary' : 'outline'}
      className={className}
      onClick={toggle}
      disabled={adding || removing}
      aria-pressed={interested}
    >
      {interested ? <BellRing className="h-4 w-4" aria-hidden="true" /> : <Bell className="h-4 w-4" aria-hidden="true" />}
      {interested ? 'Notifying you' : label}
    </Button>
  );
}
