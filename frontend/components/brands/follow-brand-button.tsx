'use client';

import { Check, Plus } from 'lucide-react';

import { Button, type ButtonProps } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { useAuth } from '@/store/AuthContext';
import {
  useCheckIfFollowingQuery,
  useFollowBrandMutation,
  useUnfollowBrandMutation,
} from '@/services/api/brands';
import { useRequireSignIn } from '@/components/content/use-require-sign-in';

/** Follow / Following toggle for a brand. Signed-out users go to login first. */
export function FollowBrandButton({
  brandId,
  brandName,
  size = 'sm',
  className,
  variantWhenFollowing = 'outline',
}: {
  brandId: string;
  brandName: string;
  size?: ButtonProps['size'];
  className?: string;
  variantWhenFollowing?: ButtonProps['variant'];
}) {
  const { user } = useAuth();
  const requireSignIn = useRequireSignIn();
  const { data: following } = useCheckIfFollowingQuery(brandId, { skip: !user });
  const [follow, { isLoading: a }] = useFollowBrandMutation();
  const [unfollow, { isLoading: b }] = useUnfollowBrandMutation();

  const toggle = () =>
    requireSignIn(async () => {
      try {
        if (following) {
          await unfollow(brandId).unwrap();
          toast({ title: `Unfollowed ${brandName}` });
        } else {
          await follow(brandId).unwrap();
          toast({ title: `Following ${brandName}`, description: "You'll see their contests first." });
        }
      } catch {
        toast({ title: "Couldn't update. Try again.", variant: 'destructive' });
      }
    });

  return (
    <Button
      size={size}
      variant={following ? variantWhenFollowing : 'default'}
      className={className}
      disabled={a || b}
      aria-pressed={!!following}
      onClick={toggle}
    >
      {following ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
      {following ? 'Following' : 'Follow'}
    </Button>
  );
}
