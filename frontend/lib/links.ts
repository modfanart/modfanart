// Canonical public URLs. Prefer the human-readable slug (added for every
// contest and product by migration 20261114000000); fall back to the id for
// rows created before it ran. The API resolves either.

export function contestHref(c: { id: string; slug?: string | null | undefined }): string {
  return `/contest/${encodeURIComponent(c.slug || c.id)}`;
}

export function productHref(p: { id: string; slug?: string | null | undefined }): string {
  return `/marketplace/product/${encodeURIComponent(p.slug || p.id)}`;
}

// Public profile URLs. Usernames and brand slugs are the identity on MOD and
// the keyword search engines index, so profiles live at readable paths:
//   /artist/<username>   (was /u/<username>; that path now 301-redirects)
//   /brand/<slug>
// Usernames are matched case-insensitively by the API; the lowercase form is
// the canonical URL (the page redirects other casings to it).
export function artistHref(username: string | null | undefined): string {
  return `/artist/${encodeURIComponent((username ?? '').trim().toLowerCase())}`;
}

export function brandHref(b: { slug?: string | null | undefined; id?: string | undefined } | string): string {
  const slug = typeof b === 'string' ? b : b.slug || b.id || '';
  return `/brand/${encodeURIComponent(slug)}`;
}
