// Site-wide SEO constants and helpers shared by server components
// (generateMetadata, JSON-LD) and the sitemap.

import { API_BASE_URL } from '@/services';

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://www.modfanofficial.com'
).replace(/\/$/, '');
export const SITE_NAME = 'MOD';

/**
 * API base for server-side fetches (profile pages, sitemap). The same URL the
 * browser clients use, from services/index.ts, so there is one place to change it.
 */
export const SERVER_API = API_BASE_URL;

export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Collapse whitespace, strip tags and cut at a word boundary for meta descriptions. */
export function metaDescription(text: string | null | undefined, max = 158): string {
  const clean = (text ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > 60 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, '')}…`;
}

/** Only http(s) URLs may appear in links or sameAs. */
export function safeUrl(url: unknown): string | null {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim()) ? url.trim() : null;
}

/**
 * Serialise JSON-LD for a <script type="application/ld+json"> tag. `<` is
 * escaped so user text (a bio containing "</script>") cannot break out.
 */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/** The name to show for a user: profile display name, else the username. */
export function artistDisplayName(u: {
  username: string;
  profile?: Record<string, unknown> | null;
}): string {
  const raw = u.profile?.['display_name'];
  const dn = typeof raw === 'string' ? raw.trim() : '';
  return dn || u.username;
}
