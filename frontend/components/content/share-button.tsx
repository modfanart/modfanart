'use client';

import { Share2 } from 'lucide-react';

import { Button, type ButtonProps } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';

/** Native share sheet where available, otherwise copy the link. */
export function ShareButton({
  title,
  text,
  size = 'sm',
  variant = 'outline',
  className,
  iconOnly = false,
}: {
  title: string;
  text?: string;
  size?: ButtonProps['size'];
  variant?: ButtonProps['variant'];
  className?: string;
  iconOnly?: boolean;
}) {
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        // ShareData must not carry text: undefined (exactOptionalPropertyTypes).
        await navigator.share(text ? { title, text, url } : { title, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast({ title: 'Link copied' });
      }
    } catch {
      /* share sheet dismissed */
    }
  };
  return (
    <Button size={iconOnly ? 'icon' : size} variant={variant} className={className} onClick={share} aria-label={iconOnly ? 'Share' : undefined}>
      <Share2 className="h-4 w-4" aria-hidden="true" />
      {!iconOnly && 'Share'}
    </Button>
  );
}
