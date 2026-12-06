import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';

import { ArtistProfileView } from '@/components/profile/artist-profile-view';
import { getPublicArtist, getPublicArtworks, type PublicArtist } from '@/lib/seo/profiles.server';
import { SITE_NAME, absoluteUrl, artistDisplayName, jsonLd, metaDescription, safeUrl } from '@/lib/seo/site';
import { artistHref } from '@/lib/links';
import type { ArtworkListItem } from '@/services/api/artworkApi';

// /artist/<username> - the artist's public portfolio (was /u/<username>,
// which now 301-redirects here). Server-rendered so the HTML carries the
// artist's name, bio, wins and artwork, with per-artist metadata, a
// canonical lowercase URL and schema.org ProfilePage data.

type Props = { params: Promise<{ username: string }> };

const SOCIAL_KEYS = ['instagram', 'twitter', 'linkedin', 'youtube', 'tiktok', 'behance', 'artstation', 'deviantart'];

function decode(raw: string): string {
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

function brandNames(u: PublicArtist): string[] {
  return [...new Set((u.wins ?? []).map((w) => w.brand?.name).filter((n): n is string => !!n))];
}

/** Thin profiles (no public work, no wins, no real bio) stay out of the index. */
function isIndexable(u: PublicArtist): boolean {
  const s = u.stats;
  return (s?.artworks_count ?? 0) > 0 || (u.wins?.length ?? 0) > 0 || (u.bio?.trim().length ?? 0) >= 40;
}

function describe(u: PublicArtist): string {
  const name = artistDisplayName(u);
  const s = u.stats;
  const brands = brandNames(u);
  const facts: string[] = [];
  if (s?.licensed_count) facts.push(`${s.licensed_count} licensed fan art design${s.licensed_count === 1 ? '' : 's'}`);
  if (s?.wins_count) facts.push(`${s.wins_count} contest win${s.wins_count === 1 ? '' : 's'}`);
  const withBrands = brands.length ? ` for ${brands.slice(0, 3).join(', ')}` : '';
  const summary = facts.length
    ? `${name} (@${u.username}) is a fan artist on MOD with ${facts.join(' and ')}${withBrands}.`
    : `${name} (@${u.username}) is a fan artist on MOD.`;
  return metaDescription(u.bio ? `${u.bio} — ${summary}` : `${summary} Browse their portfolio and official licensed fan art.`);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username: raw } = await params;
  const r = await getPublicArtist(decode(raw));
  if (r.status === 'not_found') return { title: 'Artist not found', robots: { index: false, follow: true } };
  if (r.status === 'error') return { title: `@${decode(raw)}` };

  const u = r.data;
  const name = artistDisplayName(u);
  const url = absoluteUrl(artistHref(u.username));
  const description = describe(u);
  const title = name === u.username ? `@${u.username} – Fan Art Portfolio` : `${name} (@${u.username}) – Fan Art Portfolio`;
  const image = safeUrl(u.avatar_url) || safeUrl(u.banner_url);

  return {
    title,
    description,
    alternates: { canonical: url },
    robots: isIndexable(u) ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      type: 'profile',
      url,
      siteName: SITE_NAME,
      title: `${name} (@${u.username}) on ${SITE_NAME}`,
      description,
      username: u.username,
      ...(image ? { images: [{ url: image, alt: name }] } : {}),
    },
    twitter: {
      card: 'summary',
      title: `${name} (@${u.username}) on ${SITE_NAME}`,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function ArtistPage({ params }: Props) {
  const { username: raw } = await params;
  const username = decode(raw);
  const r = await getPublicArtist(username);

  if (r.status === 'not_found') notFound();

  const artist = r.status === 'ok' ? r.data : null;
  // One URL per artist: /artist/Dhruv and /artist/dhruv would otherwise be
  // indexed as duplicates.
  if (artist && username !== artist.username.toLowerCase()) {
    permanentRedirect(artistHref(artist.username));
  }

  const artworks = artist ? await getPublicArtworks(artist.id) : [];

  return (
    <>
      {artist && (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: jsonLd(artistJsonLd(artist, artworks)) }}
        />
      )}
      <ArtistProfileView username={artist?.username ?? username} initialProfile={artist} initialArtworks={artworks} />
    </>
  );
}

function artistJsonLd(u: PublicArtist, artworks: ArtworkListItem[]) {
  const url = absoluteUrl(artistHref(u.username));
  const name = artistDisplayName(u);
  const sameAs = [safeUrl(u.website), ...SOCIAL_KEYS.map((k) => safeUrl(u.profile?.[k]))].filter(
    (x): x is string => !!x
  );
  const awards = (u.wins ?? [])
    .slice(0, 10)
    .map((w) => `${w.rank ? `#${w.rank} – ` : 'Winner – '}${w.contest.title}${w.brand ? ` (${w.brand.name})` : ''}`);

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ProfilePage',
        '@id': `${url}#page`,
        url,
        name: `${name} (@${u.username})`,
        dateCreated: u.created_at,
        ...(u.updated_at ? { dateModified: u.updated_at } : {}),
        mainEntity: { '@id': `${url}#person` },
      },
      {
        '@type': 'Person',
        '@id': `${url}#person`,
        name,
        alternateName: `@${u.username}`,
        identifier: u.username,
        url,
        jobTitle: 'Fan artist',
        ...(safeUrl(u.avatar_url) ? { image: safeUrl(u.avatar_url) } : {}),
        ...(u.bio ? { description: metaDescription(u.bio, 300) } : {}),
        ...(u.location ? { homeLocation: { '@type': 'Place', name: u.location } } : {}),
        ...(sameAs.length ? { sameAs } : {}),
        ...(awards.length ? { award: awards } : {}),
        ...(u.stats?.artworks_count
          ? {
              agentInteractionStatistic: {
                '@type': 'InteractionCounter',
                interactionType: 'https://schema.org/WriteAction',
                userInteractionCount: u.stats.artworks_count,
              },
            }
          : {}),
      },
      ...(artworks.length
        ? [
            {
              '@type': 'ItemList',
              '@id': `${url}#portfolio`,
              name: `Fan art by ${name}`,
              itemListElement: artworks.slice(0, 12).map((a, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                item: {
                  '@type': 'VisualArtwork',
                  name: a.title,
                  url: absoluteUrl(`/artwork/${a.id}`),
                  ...(safeUrl(a.thumbnail_url || a.file_url) ? { image: safeUrl(a.thumbnail_url || a.file_url) } : {}),
                  creator: { '@id': `${url}#person` },
                },
              })),
            },
          ]
        : []),
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Explore', item: absoluteUrl('/explore') },
          { '@type': 'ListItem', position: 2, name: 'Artists', item: absoluteUrl('/explore/artists') },
          { '@type': 'ListItem', position: 3, name, item: url },
        ],
      },
    ],
  };
}
