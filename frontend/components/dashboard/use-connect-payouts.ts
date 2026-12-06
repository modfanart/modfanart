'use client';

import { useCallback } from 'react';

import { useToast } from '@/components/ui/use-toast';
import {
  getApiErrorMessage,
  useCreateConnectAccountMutation,
  useGetConnectStatusQuery,
} from '@/services/api/marketplaceApi';

/**
 * Stripe Connect status + a start/finish-onboarding action. The seller
 * overview used to swallow failures (`.catch(() => null)`), so a click on
 * "Connect Stripe" that failed did nothing at all. Now it tells the user.
 */
export function useConnectPayouts() {
  const { toast } = useToast();
  const { data: status, isLoading } = useGetConnectStatusQuery();
  const [create, { isLoading: connecting }] = useCreateConnectAccountMutation();

  const connect = useCallback(async () => {
    try {
      const res = await create().unwrap();
      if (res?.url) {
        window.location.href = res.url;
        return;
      }
      toast({ title: "Couldn't open Stripe", description: 'No onboarding link was returned. Please try again.', variant: 'destructive' });
    } catch (err) {
      toast({ title: "Couldn't open Stripe", description: getApiErrorMessage(err), variant: 'destructive' });
    }
  }, [create, toast]);

  return {
    status,
    isLoading,
    connecting,
    connect,
    payoutsEnabled: !!status?.payouts_enabled,
    actionLabel: status?.connected ? 'Finish Stripe setup' : 'Connect Stripe',
  };
}
