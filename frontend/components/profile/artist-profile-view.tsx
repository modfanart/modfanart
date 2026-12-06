'use client';

// The artist's public portfolio at /artist/<username>, built to match the
// brand page: dark hero with stats, sticky section nav, then Portfolio ·
// Wins · Brands · Merch · About, and a rail of other artists.
//
// The server component passes the public profile and first page of artwork,
// so the HTML that search engines and link previews read already holds the
// real content. Client queries then refresh it with the viewer's token: the
// owner gets their full stats and all their published work plus edit links.

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import {
  BadgeCheck,
  CalendarDays,
  ExternalLink,
  Eye,
  Globe,
  Heart,
  Image as ImageIcon,
  LayoutDashboard,
  MapPin,
  Pencil,
  Trophy,
  Upload,
} from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ShareButton } from '@/components/content/share-button';
import { SectionNav } from '@/components/content/section-nav';
import { EmptyNote, Section, Stat } from '@/components/content/profile-parts';
import { ArtistCard, ArtworkCard } from '@/components/explore/explore-cards';
import { ExploreRail, RailItem } from '@/components/explore/explore-rail';
import { ProductCard } from '@/components/marketplace/product-card';
import type { RootState } from '@/store';
import {
  useGetCurrentUserQuery,
  useGetUserByUsernameQuery,
  useGetUsersByRoleSlugQuery,
  type ProfileWin,
  type UserProfile,
} from '@/services/api/userApi';
import { useGetArtworksByCreatorQuery, type ArtworkListItem } from '@/services/api/artworkApi';
import { useGetMerchProductsQuery } from '@/services/api/marketplaceApi';
import { artistHref, brandHref, contestHref } from '@/lib/links';
import { artistDisplayName, safeUrl } from '@/lib/seo/site';
import { cn } from '@/lib/utils';

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

const SOCIALS: { key: string; label: string }[] = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'twitter', label: 'X / Twitter' },
  { key: 'artstation', label: 'ArtStation' },
  { key: 'behance', label: 'Behance' },
  { key: 'deviantart', label: 'DeviantArt' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'linkedin', label: 'LinkedIn' },
];

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

type Sort = 'popular' | 'newest';

export function ArtistProfileView({
  username,
  initialProfile,
  initialArtworks,
}: {
  username: string;
  initialProfile: (UserProfile & { wins?: ProfileWin[] }) | null;
  initialArtworks: ArtworkListItem[];
}) {
  // Same wait as before: the profile endpoint is public, but asking before
  // Firebase restores the session would fetch the visitor view for the owner.
  const authInitialized = useSelector((state: RootState) => state.auth.initialized);
  const accessToken = useSelector((state: RootState) => state.auth.accessToken);

  const { data: me } = useGetCurrentUserQuery(undefined, { skip: !authInitialized || !accessToken });
  const { data: fresh, isLoading, isError, refetch } = useGetUserByUsernameQuery(username, {
    skip: !username || !authInitialized,
  });

  const profile = fresh ?? initialProfile;

  if (!profile) {
    if (!authInitialized || isLoading) return <ProfileSkeleton />;
    return (
      <div className="container flex min-h-[60vh] flex-col items-center justify-center gap-4 py-20 text-center">
        <h1 className="text-2xl font-bold">{isError ? "We couldn't load this profile" : `@${username} not found`}</h1>
        {isError ? (
          <Button variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        ) : (
          <Button asChild>
            <Link href="/explore/artists">Browse artists</Link>
          </Button>
        )}
      </div>
    );
  }

  const isOwn = !!me?.user?.username && me.user.username.toLowerCase() === profile.username.toLowerCase();
  return <ArtistContent profile={profile} isOwn={isOwn} initialArtworks={initialArtworks} />;
}

function ArtistContent({
  profile,
  isOwn,
  initialArtworks,
}: {
  profile: UserProfile & { wins?: ProfileWin[] };
  isOwn: boolean;
  initialArtworks: ArtworkListItem[];
}) {
  const name = artistDisplayName(profile);
  const stats = profile.stats;
  const wins = profile.wins ?? [];

  const [sort, setSort] = useState<Sort>('popular');
  const { data: artData, isFetching: artFetching } = useGetArtworksByCreatorQuery({
    creatorId: profile.id,
    limit: 48,
    sort,
  });
  // Server-provided first page (popular) until the client query answers.
  const artworks = artData?.artworks ?? (sort === 'popular' ? initialArtworks : []);
  const totalArt = artData?.pagination?.total ?? artworks.length;
  const artLoading = !artData && artFetching && artworks.length === 0;

  const { data: products = [] } = useGetMerchProductsQuery({ seller_id: profile.id });

  // Brands this artist has won with, most wins first.
  const brands = useMemo(() => {
    const m = new Map<string, { brand: NonNullable<ProfileWin['brand']>; count: number }>();
    for (const w of wins) {
      if (!w.brand) continue;
      const prev = m.get(w.brand.id);
      m.set(w.brand.id, { brand: w.brand, count: (prev?.count ?? 0) + 1 });
    }
    return [...m.values()].sort((a, b) => b.count - a.count);
  }, [wins]);

  const website = safeUrl(profile.website);
  const socials = SOCIALS.map((s) => ({ ...s, url: safeUrl(profile.profile?.[s.key]) })).filter(
    (s): s is { key: string; label: string; url: string } => !!s.url
  );
  const joined = new Date(profile.created_at).toLocaleDateString('en', { month: 'long', year: 'numeric' });
  const isArtist = (profile.role?.name ?? '').toLowerCase() === 'artist';

  const sections = [
    { id: 'portfolio', label: `Portfolio${totalArt ? ` (${totalArt})` : ''}` },
    ...(wins.length ? [{ id: 'wins', label: `Wins (${wins.length})` }] : []),
    ...(brands.length ? [{ id: 'brands', label: 'Brands' }] : []),
    ...(products.length ? [{ id: 'merch', label: 'Merch' }] : []),
    { id: 'about', label: 'About' },
  ];

  return (
    <div>
      {/* ── Hero ─────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-inverse text-inverse-foreground">
        {profile.banner_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profile.banner_url} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-45" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-inverse via-inverse/75 to-inverse/20" />

        <div className="container relative px-4 pb-8 pt-[calc(var(--nav-h)+5rem)] md:px-6 md:pb-10 md:pt-[calc(var(--nav-h)+8rem)]">
          <nav aria-label="Breadcrumb" className="mb-6 text-xs text-inverse-muted">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href="/explore" className="hover:text-inverse-foreground hover:underline">
                  Explore
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <Link href="/explore/artists" className="hover:text-inverse-foreground hover:underline">
                  Artists
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="text-inverse-foreground">
                @{profile.username}
              </li>
            </ol>
          </nav>

          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
              <Avatar className="h-24 w-24 shrink-0 border-4 border-inverse shadow-xl md:h-32 md:w-32">
                <AvatarImage src={profile.avatar_url ?? undefined} alt={`${name}'s avatar`} />
                <AvatarFallback className="bg-primary-subtle text-3xl font-bold text-accent-foreground">
                  {profile.username.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 space-y-2">
                <h1 className="flex flex-wrap items-center gap-2 text-3xl font-extrabold md:text-5xl">
                  {name}
                  {(stats?.licensed_count ?? 0) > 0 && (
                    <BadgeCheck className="h-7 w-7 text-primary" aria-label="Licensed artist" />
                  )}
                </h1>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-inverse-muted">
                  <span className="font-medium text-inverse-foreground">@{profile.username}</span>
                  {isArtist && <span>Fan artist</span>}
                  {profile.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {profile.location}
                    </span>
                  )}
                </p>
                {profile.bio && <p className="line-clamp-2 max-w-2xl text-inverse-muted">{profile.bio}</p>}
                <ul className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-sm">
                  <Stat icon={ImageIcon} value={String(stats?.licensed_count ?? 0)} label="licensed designs" />
                  <Stat icon={Trophy} value={String(stats?.wins_count ?? wins.length)} label={(stats?.wins_count ?? wins.length) === 1 ? 'win' : 'wins'} />
                  <Stat icon={Heart} value={compact.format(stats?.likes_received ?? 0)} label="favourites" />
                  <Stat icon={Eye} value={compact.format(stats?.views_received ?? 0)} label="views" />
                </ul>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ShareButton
                title={`${name} (@${profile.username}) on MOD`}
                size="lg"
                className="rounded-full border-white/30 bg-transparent text-inverse-foreground hover:bg-white/10"
              />
              {isOwn && (
                <>
                  <Button asChild size="lg" className="rounded-full">
                    <Link href="/settings">
                      <Pencil className="h-4 w-4" aria-hidden="true" /> Edit profile
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="rounded-full border-white/30 bg-transparent text-inverse-foreground hover:bg-white/10">
                    <Link href="/dashboard">
                      <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> Dashboard
                    </Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="container space-y-12 px-4 py-8 md:px-6">
        {isOwn && (
          <p className="rounded-xl border bg-primary-subtle/50 p-4 text-sm">
            <span className="font-medium">This is your public page.</span> Visitors see licensed contest winners only;
            other published work is listed here for you. Share it as{' '}
            <span className="font-mono text-accent-foreground">modfanofficial.com{artistHref(profile.username)}</span>.
          </p>
        )}

        <SectionNav sections={sections} />

        {/* Portfolio */}
        <Section id="portfolio" title="Portfolio" subtitle={`Fan art by ${name}`}>
          <div className="mb-4 flex items-center gap-1" role="radiogroup" aria-label="Sort portfolio">
            {(['popular', 'newest'] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={sort === s}
                onClick={() => setSort(s)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  sort === s ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {s === 'popular' ? 'Most loved' : 'Newest'}
              </button>
            ))}
          </div>
          {artLoading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="aspect-[4/5] rounded-xl" />
              ))}
            </div>
          ) : artworks.length ? (
            <ul className={cn('grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6', artFetching && 'opacity-70 transition-opacity')}>
              {artworks.map((a) => (
                <li key={a.id}>
                  {/* creator omitted: every card here is by this artist */}
                  <ArtworkCard artwork={{ ...a, creator: null }} className="w-full sm:w-full" />
                </li>
              ))}
            </ul>
          ) : isOwn ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-8 text-center">
              <p className="text-muted-foreground">Your portfolio is empty. Upload artwork and enter contests to build it.</p>
              <Button asChild>
                <Link href="/dashboard/artworks/new">
                  <Upload className="h-4 w-4" aria-hidden="true" /> Upload artwork
                </Link>
              </Button>
            </div>
          ) : (
            <EmptyNote>No public artwork yet. Licensed contest winners appear here.</EmptyNote>
          )}
        </Section>

        {/* Wins */}
        {wins.length > 0 && (
          <Section id="wins" title="Contest wins" subtitle="Official brand contests this artist has won">
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {wins.map((w) => (
                <li key={w.entry_id}>
                  <WinCard win={w} />
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* Brands */}
        {brands.length > 0 && (
          <Section id="brands" title="Brands worked with" subtitle={`Brands that picked ${name}'s work`}>
            <ul className="flex flex-wrap gap-3">
              {brands.map(({ brand, count }) => (
                <li key={brand.id}>
                  <Link
                    href={brandHref(brand)}
                    className="flex items-center gap-3 rounded-full border bg-card py-1.5 pl-1.5 pr-4 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-muted text-xs font-semibold">
                      {brand.logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={brand.logo_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        brand.name.slice(0, 2).toUpperCase()
                      )}
                    </span>
                    <span className="text-sm font-medium">{brand.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {count} win{count === 1 ? '' : 's'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* Merch */}
        {products.length > 0 && (
          <Section id="merch" title="Merch" subtitle={`Products featuring ${name}'s art`}>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {products.slice(0, 8).map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </Section>
        )}

        {/* About */}
        <Section id="about" title={`About ${name}`}>
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
            <p className="whitespace-pre-line leading-7">
              {profile.bio || (isOwn ? 'Add a short bio in Settings so brands know who you are.' : `${name} hasn't added a bio yet.`)}
            </p>
            <dl className="space-y-3 rounded-2xl border bg-card p-5 text-sm">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <dt className="text-muted-foreground">On MOD since</dt>
                <dd className="ml-auto font-medium">{joined}</dd>
              </div>
              {(stats?.contests_entered ?? 0) > 0 && (
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <dt className="text-muted-foreground">Contests entered</dt>
                  <dd className="ml-auto font-medium">{stats?.contests_entered}</dd>
                </div>
              )}
              {website && (
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <dt className="text-muted-foreground">Website</dt>
                  <dd className="ml-auto">
                    <a href={website} target="_blank" rel="noopener noreferrer me" className="inline-flex items-center gap-1 font-medium text-accent-foreground hover:underline">
                      {hostOf(website)}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </dd>
                </div>
              )}
              {socials.map((s) => (
                <div key={s.key} className="flex items-center gap-2">
                  <ExternalLink className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <dt className="text-muted-foreground">{s.label}</dt>
                  <dd className="ml-auto">
                    <a href={s.url} target="_blank" rel="noopener noreferrer me" className="font-medium text-accent-foreground hover:underline">
                      {hostOf(s.url)}
                    </a>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </Section>
      </div>

      <MoreArtists exclude={profile.id} />
    </div>
  );
}

function WinCard({ win }: { win: ProfileWin }) {
  const rankLabel = win.rank === 1 ? '1st place' : win.rank === 2 ? '2nd place' : win.rank === 3 ? '3rd place' : win.rank ? `#${win.rank}` : 'Winner';
  const contestLink = contestHref({ id: win.contest.id, slug: win.contest.slug });
  return (
    <article className="flex h-full gap-3 rounded-xl border bg-card p-3">
      {win.artwork ? (
        <Link href={`/artwork/${win.artwork.id}`} className="block h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-muted">
          {win.artwork.thumbnail_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={win.artwork.thumbnail_url} alt={win.artwork.title} loading="lazy" className="h-full w-full object-cover" />
          )}
        </Link>
      ) : (
        <span className="flex h-20 w-16 shrink-0 items-center justify-center rounded-lg bg-warning-subtle text-warning-strong">
          <Trophy className="h-6 w-6" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <span className="inline-flex items-center gap-1 rounded-full bg-warning-subtle px-2 py-0.5 text-xs font-semibold text-warning-strong">
          <Trophy className="h-3 w-3" aria-hidden="true" />
          {rankLabel}
        </span>
        <h3 className="line-clamp-2 text-sm font-semibold">
          <Link href={contestLink} className="hover:underline">
            {win.contest.title}
          </Link>
        </h3>
        {win.brand && (
          <p className="text-xs text-muted-foreground">
            by{' '}
            <Link href={brandHref(win.brand)} className="font-medium text-foreground hover:underline">
              {win.brand.name}
            </Link>
          </p>
        )}
        {win.artwork && <p className="line-clamp-1 text-xs text-muted-foreground">“{win.artwork.title}” · licensed</p>}
      </div>
    </article>
  );
}

function MoreArtists({ exclude }: { exclude: string }) {
  const { data, isLoading } = useGetUsersByRoleSlugQuery({ roleSlug: 'ARTIST', page: 1, limit: 13, search: '' });
  const list = (data?.users ?? []).filter((u) => u.id !== exclude).slice(0, 12);
  return (
    <div className="container px-4 pb-14 md:px-6">
      <ExploreRail title="More artists on MOD" href="/explore/artists" loading={isLoading} isEmpty={!list.length}>
        {list.map((u) => (
          <RailItem key={u.id}>
            <ArtistCard artist={u} />
          </RailItem>
        ))}
      </ExploreRail>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading profile">
      <div className="bg-inverse">
        <div className="container flex items-end gap-5 px-4 pb-8 pt-[calc(var(--nav-h)+5rem)] md:px-6 md:pt-[calc(var(--nav-h)+8rem)]">
          <Skeleton className="h-24 w-24 rounded-full bg-white/10 md:h-32 md:w-32" />
          <div className="flex-1 space-y-3">
            <Skeleton className="h-10 w-1/2 bg-white/10" />
            <Skeleton className="h-5 w-2/3 bg-white/10" />
          </div>
        </div>
      </div>
      <div className="container grid grid-cols-2 gap-4 px-4 py-8 md:grid-cols-6 md:px-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[4/5] rounded-xl" />
        ))}
      </div>
    </div>
  );
}
