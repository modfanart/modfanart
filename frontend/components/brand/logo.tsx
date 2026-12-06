import Image from 'next/image';
import { cn } from '@/lib/utils';

/**
 * The one MOD logo. Every surface uses this instead of pointing at its own
 * copy of the image (there used to be four, on three hosts).
 *
 * variant: 'full' = MOD wordmark · 'mark' = the M on its own
 * tone:    'dark' = for light backgrounds · 'light' = white, for dark/photo backgrounds
 *
 * Assets live in /public/brand. Generated from the original wordmark.
 */
type LogoProps = {
  variant?: 'full' | 'mark';
  tone?: 'dark' | 'light';
  className?: string;
  priority?: boolean;
};

const SRC = {
  full: { dark: '/brand/mod-logo-dark.png', light: '/brand/mod-logo-light.png', w: 731, h: 258 },
  mark: { dark: '/brand/mod-mark-dark.png', light: '/brand/mod-mark-light.png', w: 258, h: 258 },
} as const;

export function Logo({ variant = 'full', tone = 'dark', className, priority = false }: LogoProps) {
  const s = SRC[variant];
  return (
    <Image
      src={s[tone]}
      alt="MOD"
      width={s.w}
      height={s.h}
      priority={priority}
      className={cn('h-8 w-auto', className)}
    />
  );
}