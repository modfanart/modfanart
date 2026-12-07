import { cache } from 'react';

import type { ProfileWin, UserProfile } from '@/services/api/userApi';
import type { ArtworkListItem } from '@/services/api/artworkApi';
import type { Brand } from '@/services/api/brands';
import { SERVER_API } from '@/lib/seo/site';

// Server-side reads for the public profile pages. They run without the
// visitor's token, so they always return the public view - exactly what
// search engines and link previews should see. Responses are cached for five
// minutes; React's cache() dedupes the call shared by generateMetadata and
// the page within one request.

const REVALIDATE = 300;

export type FetchResult<T> = { status: 'ok'; data: T } | { status: 'not_found' } | { status: 'error' };

async function getJson<T>(path: string): Promise<FetchResult<T>> {
  try {
    const res = await fetch(`${SERVER_API}${path}`, { next: { revalidate: REVALIDATE } });
    if (res.status === 404 || res.status === 400) return { status: 'not_found' };
    if (!res.ok) return { status: 'error' };
    return { status: 'ok', data: (await res.json()) as T };
  } catch {
    return { status: 'error' };
  }
}

export type PublicArtist = UserProfile & { wins?: ProfileWin[] };

export const getPublicArtist = cache(async (username: string): Promise<FetchResult<PublicArtist>> => {
  const r = await getJson<{ success: boolean; user: PublicArtist }>(`/users/by-username/${encodeURIComponent(username)}`);
  if (r.status !== 'ok') return r;
  return r.data?.user ? { status: 'ok', data: r.data.user } : { status: 'not_found' };
});

export const getPublicArtworks = cache(async (creatorId: string): Promise<ArtworkListItem[]> => {
  const r = await getJson<{ artworks: ArtworkListItem[] }>(
    `/artwork/by-creator/${encodeURIComponent(creatorId)}?limit=24&sort=popular`
  );
  return r.status === 'ok' ? (r.data.artworks ?? []) : [];
});

export const getPublicBrand = cache(async (slug: string): Promise<FetchResult<Brand>> => {
  const r = await getJson<Brand>(`/brands/slug/${encodeURIComponent(slug)}`);
  if (r.status !== 'ok') return r;
  return r.data?.id ? r : { status: 'not_found' };
});
