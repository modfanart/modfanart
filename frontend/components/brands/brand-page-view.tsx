'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  ExternalLink,
  Globe,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Pin,
  Settings,
  Trophy,
  Users,
} from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { artistHref, contestHref } from '@/lib/links';
import { formatPrizePool, getContestPhase, type ContestPhase } from '@/lib/contests/phase';
import { countdownParts } from '@/lib/explore/deadline';
import { useGetAllBrandsQuery, useGetBrandBySlugQuery, useGetBrandPostsQuery, type Brand, type BrandPost } from '@/services/api/brands';
import { useGetContestsQuery, useGetMyContestInterestsQuery, type Contest } from '@/services/api/contestsApi';
import { useGetArtworksQuery } from '@/services/api/artworkApi';
import { useGetMerchProductsQuery } from '@/services/api/marketplaceApi';
import { useAuth } from '@/store/AuthContext';

import { FollowBrandButton } from '@/components/brands/follow-brand-button';
import { NotifyMeButton } from '@/components/contests/notify-me-button';
import { ShareButton } from '@/components/content/share-button';
import { SectionNav } from '@/components/content/section-nav';
import { Lightbox } from '@/components/content/lightbox';
import { ProductCard } from '@/components/marketplace/product-card';
import { ExploreRail, RailItem } from '@/components/explore/explore-rail';
import { ArtworkCard, BrandCard, ContestCard } from '@/components/explore/explore-cards';
import { EmptyNote, Section, Stat } from '@/components/content/profile-parts';

/**
 * Brand page — the brand's home on MOD, combining Moctale's two ideas for a
 * franchise: a studio page (everything it has made, clickable) and a fan club
 * (follow it, see its updates and the fans' work).
 *
 *   hero (banner, logo, verified, stats, Follow) → "open now" spotlight
 *   → Contests (open / coming up / past) → licensed fan art → winning artists
 *   → updates (posts) → official merch → about → similar brands.
 */

const SAFE_URL = /^https?:\/\//i;
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const usd = (n: number) => `$${compact.format(n)}`;
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/**
 * Rendered by app/(explore)/brand/[slug]/page.tsx (a server component that
 * fetches the public brand for metadata and the first paint). `initialBrand`
 * makes the server HTML carry the real hero and sections instead of a
 * skeleton; the client query then refreshes it with the viewer's token so
 * managers get their extra controls and drafts.
 */
export function BrandPageView({ slug, initialBrand }: { slug: string; initialBrand?: Brand | null | undefined }) {
  const { data, isLoading } = useGetBrandBySlugQuery(slug, { skip: !slug });
  const brand = data ?? initialBrand ?? undefined;

  if (!brand && isLoading) return <BrandSkeleton />;
  if (!brand) {
    return (
      <div className="container flex min-h-[60vh] flex-col items-center justify-center gap-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Brand not found</h1>
        <p className="max-w-md text-muted-foreground">This brand page doesn't exist or isn't public yet.</p>
        <Button asChild>
          <Link href="/explore/brands">Browse brands</Link>
        </Button>
      </div>
    );
  }
  return <BrandContent brand={brand} />;
}

function BrandContent({ brand }: { brand: Brand }) {
  const { user } = useAuth();
  const stats = brand.stats;

  const { data: contestsData, isLoading: contestsLoading } = useGetContestsQuery({ brandId: brand.id, limit: 100 });
  const { data: interests } = useGetMyContestInterestsQuery(undefined, { skip: !user });
  const interested = useMemo(() => new Set(interests?.contest_ids ?? []), [interests]);

  const contests = useMemo(() => {
    const now = Date.now();
    return (contestsData?.contests ?? [])
      .map((c) => ({ ...c, phase: getContestPhase(c, now) as ContestPhase }))
      .filter((c) => c.phase !== 'draft');
  }, [contestsData]);
  const open = contests
    .filter((c) => c.phase === 'open')
    .sort((a, b) => +new Date(a.submission_end_date) - +new Date(b.submission_end_date));
  const upcoming = contests
    .filter((c) => c.phase === 'upcoming')
    .sort((a, b) => +new Date(a.start_date) - +new Date(b.start_date));
  const past = contests
    .filter((c) => ['closed', 'judging', 'completed'].includes(c.phase))
    .sort((a, b) => +new Date(b.submission_end_date) - +new Date(a.submission_end_date));

  const { data: artData, isLoading: artLoading } = useGetArtworksQuery({ brand: brand.id, sort: 'popular', limit: 18 });
  const fanArt = artData?.artworks ?? [];
  const totalArt = artData?.pagination?.total ?? fanArt.length;
  // Featured by the brand (brand_artworks), already filtered to public by the API.
  const featured = (brand.artworks ?? []) as any[];

  // Artists who've won with this brand, from the licensed fan art.
  const artists = useMemo(() => {
    const seen = new Map<string, { id: string; username: string; avatar_url: string | null; count: number }>();
    for (const a of fanArt) {
      const c = a.creator;
      if (!c?.username) continue;
      const prev = seen.get(c.id);
      seen.set(c.id, { id: c.id, username: c.username, avatar_url: c.avatar_url, count: (prev?.count ?? 0) + 1 });
    }
    return [...seen.values()].sort((a, b) => b.count - a.count).slice(0, 12);
  }, [fanArt]);

  const { data: posts = [], isLoading: postsLoading } = useGetBrandPostsQuery(brand.id);
  const publicPosts = posts.filter((p) => p.status === 'published' || brand.is_manager);

  const { data: products = [] } = useGetMerchProductsQuery({ brand_id: brand.id });

  const socials = Object.entries(brand.social_links ?? {}).filter(
    ([, url]) => typeof url === 'string' && SAFE_URL.test(url)
  ) as [string, string][];
  const website = brand.website && SAFE_URL.test(brand.website) ? brand.website : null;
  // Only active (verified) brands are public, so the badge marks an official brand.
  const isVerified = brand.status === 'active';

  const sections = [
    { id: 'contests', label: `Contests${contests.length ? ` (${contests.length})` : ''}` },
    { id: 'fan-art', label: 'Fan art' },
    ...(artists.length ? [{ id: 'artists', label: 'Artists' }] : []),
    { id: 'updates', label: 'Updates' },
    ...(products.length ? [{ id: 'merch', label: 'Merch' }] : []),
    { id: 'about', label: 'About' },
  ];

  return (
    <div>
      {/* ── Hero ─────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-inverse text-inverse-foreground">
        {brand.banner_url && (
          <img src={brand.banner_url} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-45" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-inverse via-inverse/75 to-inverse/20" />

        <div className="container relative px-4 pb-8 pt-[calc(var(--nav-h)+5rem)] md:px-6 md:pb-10 md:pt-[calc(var(--nav-h)+8rem)]">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl border-4 border-inverse bg-white shadow-xl md:h-32 md:w-32">
                {brand.logo_url ? (
                  <img src={brand.logo_url} alt={`${brand.name} logo`} className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-3xl font-bold text-accent-foreground">
                    {brand.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0 space-y-2">
                <h1 className="flex flex-wrap items-center gap-2 text-3xl font-extrabold md:text-5xl">
                  {brand.name}
                  {isVerified && (
                    <BadgeCheck className="h-7 w-7 text-primary" aria-label="Official brand" />
                  )}
                </h1>
                {brand.description && (
                  <p className="line-clamp-2 max-w-2xl text-inverse-muted">{brand.description}</p>
                )}
                <ul className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-sm">
                  <Stat icon={Users} value={compact.format(brand.followers_count ?? 0)} label="followers" />
                  {stats && <Stat icon={Trophy} value={String(stats.contests_count)} label={stats.contests_count === 1 ? 'contest' : 'contests'} />}
                  {stats && stats.prizes_offered_usd > 0 && <Stat icon={Trophy} value={usd(stats.prizes_offered_usd)} label="in prizes" />}
                  {stats && <Stat icon={ImageIcon} value={String(stats.licensed_winners_count)} label="licensed designs" />}
                </ul>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <FollowBrandButton brandId={brand.id} brandName={brand.name} size="lg" className="rounded-full" variantWhenFollowing="secondary" />
              <ShareButton title={brand.name} size="lg" className="rounded-full border-white/30 bg-transparent text-inverse-foreground hover:bg-white/10" />
              {brand.is_manager && (
                <Button asChild size="lg" variant="outline" className="rounded-full border-white/30 bg-transparent text-inverse-foreground hover:bg-white/10">
                  <Link href="/dashboard">
                    <Settings className="h-4 w-4" aria-hidden="true" /> Manage
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="container space-y-12 px-4 py-8 md:px-6">
        {/* Open now spotlight */}
        {open[0] && <OpenNow contest={open[0]} more={open.length - 1} />}

        <SectionNav sections={sections} />

        {/* Contests */}
        <Section id="contests" title="Contests" subtitle={`Official fan art contests run by ${brand.name}`}>
          <ContestTabs
            open={open}
            upcoming={upcoming}
            past={past}
            loading={contestsLoading}
            brand={brand}
            interested={interested}
            signedIn={!!user}
          />
        </Section>

        {/* Fan art */}
        <Section
          id="fan-art"
          title="Licensed fan art"
          subtitle={`Winning designs ${brand.name} has approved and licensed`}
          action={totalArt > 0 ? { href: `/gallery?brand=${encodeURIComponent(brand.slug)}`, label: `See all ${totalArt}` } : undefined}
        >
          {artLoading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5] rounded-xl" />)}
            </div>
          ) : fanArt.length ? (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {fanArt.slice(0, 12).map((a) => (
                <li key={a.id}>
                  <ArtworkCard artwork={a} className="w-full sm:w-full" />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote>
              No licensed designs yet. Winning entries appear here once {brand.name} finalises their licensing.
            </EmptyNote>
          )}

          {featured.length > 0 && (
            <div className="mt-8">
              <h3 className="mb-3 font-semibold">Featured by {brand.name}</h3>
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {featured.map((a) => (
                  <li key={a.id}>
                    <Link href={`/artwork/${a.id}`} className="group block">
                      <div className="aspect-[4/5] overflow-hidden rounded-xl bg-muted">
                        {(a.thumbnail_url || a.file_url) && (
                          <img src={a.thumbnail_url || a.file_url} alt={a.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                        )}
                      </div>
                      <p className="mt-2 line-clamp-1 text-sm font-medium">{a.title}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>

        {/* Artists */}
        {artists.length > 0 && (
          <Section id="artists" title={`Artists who've won with ${brand.name}`}>
            <ul className="flex flex-wrap gap-4">
              {artists.map((a) => (
                <li key={a.id}>
                  <Link href={artistHref(a.username)} className="flex w-28 flex-col items-center gap-2 rounded-xl p-2 text-center hover:bg-accent">
                    <Avatar className="h-16 w-16 ring-2 ring-primary/20">
                      <AvatarImage src={a.avatar_url ?? undefined} alt="" />
                      <AvatarFallback className="bg-primary-subtle text-accent-foreground">{a.username.slice(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <span className="line-clamp-1 w-full text-sm font-medium">@{a.username}</span>
                    <span className="text-xs text-muted-foreground">
                      {a.count} {a.count === 1 ? 'design' : 'designs'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* Updates */}
        <Section id="updates" title="Updates" subtitle={`News, drops and announcements from ${brand.name}`}>
          {postsLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-32 w-full rounded-xl" />
              <Skeleton className="h-32 w-full rounded-xl" />
            </div>
          ) : publicPosts.length ? (
            <ul className="grid gap-4 md:grid-cols-2">
              {publicPosts.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <PostCard post={p} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote>
              No updates yet. Follow {brand.name} to get notified when they post or open a contest.
            </EmptyNote>
          )}
        </Section>

        {/* Merch */}
        {products.length > 0 && (
          <Section
            id="merch"
            title="Official merch"
            subtitle="Licensed fan designs, made into real products"
            action={{ href: `/marketplace/storefront/${brand.id}`, label: 'Visit store' }}
          >
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {products.slice(0, 8).map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </Section>
        )}

        {/* About */}
        <Section id="about" title={`About ${brand.name}`}>
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
            <p className="whitespace-pre-line leading-7">{brand.description || `${brand.name} hasn't added a description yet.`}</p>
            <dl className="space-y-3 rounded-2xl border bg-card p-5 text-sm">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <dt className="text-muted-foreground">On MOD since</dt>
                <dd className="ml-auto font-medium">
                  {new Date(brand.created_at).toLocaleDateString('en', { month: 'short', year: 'numeric' })}
                </dd>
              </div>
              {website && (
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <dt className="text-muted-foreground">Website</dt>
                  <dd className="ml-auto">
                    <a href={website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-accent-foreground hover:underline">
                      {hostOf(website)}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </dd>
                </div>
              )}
              {socials.map(([platform, url]) => (
                <div key={platform} className="flex items-center gap-2">
                  <ExternalLink className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <dt className="capitalize text-muted-foreground">{platform}</dt>
                  <dd className="ml-auto">
                    <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-accent-foreground hover:underline">
                      Open
                    </a>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </Section>
      </div>

      <SimilarBrands brandId={brand.id} />
    </div>
  );
}

/* ── Pieces ────────────────────────────────────────────────────────── */

function OpenNow({ contest, more }: { contest: Contest; more: number }) {
  const left = countdownParts(contest.submission_end_date);
  return (
    <section aria-label="Open now" className="overflow-hidden rounded-2xl border border-primary/30 bg-primary-subtle">
      <div className="grid gap-0 md:grid-cols-[320px_minmax(0,1fr)]">
        <div className="aspect-video bg-muted md:aspect-auto">
          {contest.hero_image && <img src={contest.hero_image} alt="" className="h-full w-full object-cover" />}
        </div>
        <div className="flex flex-col justify-center gap-3 p-5 md:p-6">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" /> Open now
          </span>
          <h2 className="text-xl font-bold md:text-2xl">{contest.title}</h2>
          <p className="text-sm text-muted-foreground">
            {formatPrizePool(contest.prizes)} prize pool · closes in {left.days}d {left.hours}h
            {more > 0 ? ` · ${more} more open` : ''}
          </p>
          <div>
            <Button asChild className="rounded-full">
              <Link href={contestHref(contest)}>
                Enter the contest <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function ContestTabs({
  open,
  upcoming,
  past,
  loading,
  brand,
  interested,
  signedIn,
}: {
  open: Contest[];
  upcoming: Contest[];
  past: Contest[];
  loading: boolean;
  brand: Brand;
  interested: Set<string>;
  signedIn: boolean;
}) {
  const tabs = [
    { key: 'open', label: 'Open now', list: open },
    { key: 'upcoming', label: 'Coming up', list: upcoming },
    { key: 'past', label: 'Past & winners', list: past },
  ] as const;
  const firstWithItems = tabs.find((t) => t.list.length)?.key ?? 'open';
  const [active, setActive] = useState<(typeof tabs)[number]['key'] | null>(null);
  const current = tabs.find((t) => t.key === (active ?? firstWithItems))!;
  const brandLite = { id: brand.id, name: brand.name, slug: brand.slug, logo_url: brand.logo_url };

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Contest phase" className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={current.key === t.key}
            onClick={() => setActive(t.key)}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition',
              current.key === t.key ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t.label}
            <span className={cn('rounded-full px-1.5 text-xs', current.key === t.key ? 'bg-white/20' : 'bg-muted')}>{t.list.length}</span>
          </button>
        ))}
      </div>
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}
        </div>
      ) : current.list.length ? (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {current.list.map((c) => (
            <li key={c.id} className="flex flex-col gap-2">
              <ContestCard contest={c} brand={brandLite} className="w-full sm:w-full" />
              {current.key === 'upcoming' && (
                <NotifyMeButton contestId={c.id} contestTitle={c.title} interested={signedIn ? interested.has(c.id) : false} className="w-full rounded-full" />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyNote>
          {current.key === 'open'
            ? `Nothing open from ${brand.name} right now. Follow them to hear when the next one opens.`
            : current.key === 'upcoming'
              ? 'No contests announced yet.'
              : 'No past contests yet.'}
        </EmptyNote>
      )}
    </div>
  );
}

function PostCard({ post }: { post: BrandPost }) {
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const media = (post.media_urls ?? []).filter((u) => SAFE_URL.test(u));
  const long = (post.content ?? '').length > 240;
  return (
    <article className="h-full rounded-2xl border bg-card p-5">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {post.is_pinned && (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary-subtle px-2 py-0.5 font-medium text-accent-foreground">
            <Pin className="h-3 w-3" aria-hidden="true" /> Pinned
          </span>
        )}
        <time dateTime={post.created_at}>
          {new Date(post.created_at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })}
        </time>
        {post.status !== 'published' && <span className="rounded-full bg-muted px-2 py-0.5 capitalize">{post.status}</span>}
      </div>
      <h3 className="mt-2 text-lg font-semibold">{post.title}</h3>
      {post.content && (
        <p className={cn('mt-2 whitespace-pre-line text-sm leading-6 text-foreground', !expanded && 'line-clamp-4')}>{post.content}</p>
      )}
      {long && (
        <button type="button" onClick={() => setExpanded((e) => !e)} className="mt-1 text-sm font-medium text-accent-foreground hover:underline">
          {expanded ? 'Show less' : 'Read more'}
        </button>
      )}
      {media.length > 0 && (
        <div className={cn('mt-3 grid gap-2', media.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
          {media.slice(0, 4).map((u, i) => (
            <button key={u} type="button" onClick={() => setZoom(i)} className="aspect-video overflow-hidden rounded-lg bg-muted" aria-label={`View image ${i + 1} full screen`}>
              <img src={u} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      <div className="mt-4 flex items-center gap-4 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Heart className="h-4 w-4" aria-hidden="true" /> {post.likes_count ?? 0}
        </span>
        <span className="inline-flex items-center gap-1">
          <MessageCircle className="h-4 w-4" aria-hidden="true" /> {post.comments_count ?? 0}
        </span>
      </div>
      <Lightbox
        images={media.map((src) => ({ src, alt: post.title }))}
        index={zoom}
        onIndexChange={setZoom}
        onClose={() => setZoom(null)}
      />
    </article>
  );
}

function SimilarBrands({ brandId }: { brandId: string }) {
  const { data, isLoading } = useGetAllBrandsQuery({ limit: 13, offset: 0, sortBy: 'followers_count', sortOrder: 'desc', status: 'active' });
  const list = (data?.brands ?? []).filter((b) => b.id !== brandId).slice(0, 12);
  return (
    <div className="container px-4 pb-14 md:px-6">
      <ExploreRail title="More brands on MOD" href="/explore/brands" loading={isLoading} isEmpty={!list.length}>
        {list.map((b) => (
          <RailItem key={b.id}>
            <BrandCard brand={b} />
          </RailItem>
        ))}
      </ExploreRail>
    </div>
  );
}

function BrandSkeleton() {
  return (
    <div role="status" aria-label="Loading brand">
      <div className="bg-inverse">
        <div className="container flex items-end gap-5 px-4 pb-8 pt-[calc(var(--nav-h)+5rem)] md:px-6 md:pt-[calc(var(--nav-h)+8rem)]">
          <Skeleton className="h-24 w-24 rounded-2xl bg-white/10 md:h-32 md:w-32" />
          <div className="flex-1 space-y-3">
            <Skeleton className="h-10 w-1/2 bg-white/10" />
            <Skeleton className="h-5 w-2/3 bg-white/10" />
          </div>
        </div>
      </div>
      <div className="container grid grid-cols-2 gap-4 px-4 py-8 md:grid-cols-4 md:px-6">
        {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5] rounded-xl" />)}
      </div>
    </div>
  );
}
