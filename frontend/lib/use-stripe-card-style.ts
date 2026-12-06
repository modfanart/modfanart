'use client';

import { useMemo } from 'react';

/**
 * Style for Stripe's <CardElement>. The card field lives in an iframe and can't
 * see our CSS variables, so the design tokens are resolved here and passed in.
 * Shared by the marketplace checkout and the artwork licence checkout.
 */
export function useStripeCardStyle() {
  return useMemo(() => {
    if (typeof window === 'undefined') return { base: { fontSize: '16px' } };
    const css = getComputedStyle(document.documentElement);
    const tok = (name: string) =>
      `hsl(${css.getPropertyValue(`--${name}`).trim().replace(/ /g, ', ')})`;
    return {
      base: {
        fontSize: '16px',
        color: tok('foreground'),
        iconColor: tok('primary'),
        fontFamily: getComputedStyle(document.body).fontFamily,
        '::placeholder': { color: tok('muted-foreground') },
      },
      invalid: { color: tok('destructive-strong'), iconColor: tok('destructive-strong') },
    };
  }, []);
}
