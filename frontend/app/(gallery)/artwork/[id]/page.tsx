'use client';
import { artistHref } from '@/lib/links';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { format } from 'date-fns';
import { ArrowLeft, FileText, Heart, Maximize2, Medal, Pencil, ShieldCheck, Trophy } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
import { isPdfUrl } from '@/lib/utils/file-type';
import { useAuth } from '@/store/AuthContext';
import { useGetArtworkQuery, useGetArtworksQuery, type Artwork } from '@/services/api/artworkApi';
import { useGetArtworkTagsQuery } from '@/services/api/artworkTagsApi';
import { useIsArtworkFavoritedQuery, useToggleFavoriteMutation } from '@/services/api/favoriteApi';

import { ProductReviews } from '@/components/marketplace/product-reviews';
import { ShareButton } from '@/components/content/share-button';
import { Lightbox } from '@/components/content/lightbox';
import { useRequireSignIn } from '@/components/content/use-require-sign-in';
import { ExploreRail, RailItem } from '@/components/explore/explore-rail';
import { ArtworkCard, ArtworkCardSkeleton } from '@/components/explore/explore-cards';

/**
 * Artwork page, laid out like a Moctale title page:
 *   backdrop of the art itself → zoomable artwork + title, artist, where it won
 *   → clickable categories/tags → actions (favourite, share, license)
 *   → about, licensing, reviews → "more from the artist / brand / like this".
 */

const usd = (cents: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(cents / 100);

const LICENSE_COPY: Record<string, string> = {
  personal: 'Prints, wallpapers and other personal, non-commercial use.',
  commercial: 'Use on products and marketing you sell.',
  exclusive: 'Commercial use, and the artwork is taken off the market for others.',
};

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]}`;

export default function ArtworkPage() {
  const { id } = useParams<{ id: string }>();
  const { data: artwork, isLoading, isError } = useGetArtworkQuery(id!, { skip: !id });
  const { data: tags = [] } = useGetArtworkTagsQuery(id!, { skip: !id });
  const [zoom, setZoom] = useState(false);

  if (isLoading) return <ArtworkSkeleton />;

  if (isError || !artwork) {
    return (
      <div className="container flex min-h-[60vh] flex-col items-center justify-center gap-4 py-20 text-center">
        <h1 className="text-2xl font-bold">This artwork isn't available</h1>
        <p className="max-w-md text-muted-foreground">
          It may still be in review with the brand, or it was removed. Lots of approved fan art is in the gallery.
        </p>
        <Button asChild>
          <Link href="/gallery">Browse the gallery</Link>
        </Button>
      </div>
    );
  }

  return <ArtworkContent artwork={artwork} tags={tags} zoom={zoom} setZoom={setZoom} />;
}

function ArtworkContent({
  artwork,
  tags,
  zoom,
  setZoom,
}: {
  artwork: Artwork;
  tags: { id: string; name: string; slug?: string }[];
  zoom: boolean;
  setZoom: (z: boolean) => void;
}) {
  const src = artwork.file_url || artwork.thumbnail_url || '';
  const isPdf = isPdfUrl(src);
  const creator = artwork.creator;
  const wins = (artwork.provenance ?? []).filter((p) => p.entry_status === 'winner');
  const firstWin = wins[0];
  const tiers = (artwork.pricing_tiers ?? []).filter((t) => t.is_active);
  const cheapest = tiers.length ? Math.min(...tiers.map((t) => t.price_usd_cents)) : null;
  const categories = artwork.categories ?? [];

  return (
    <div>
      {/* ── Backdrop hero ─────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-inverse text-inverse-foreground">
        {!isPdf && src && (
          <img src={src} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-3xl" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-inverse/30 via-inverse/70 to-inverse" />

        <div className="container relative grid gap-8 px-4 pb-8 pt-[calc(var(--nav-h)+1.5rem)] md:px-6 md:pb-12 md:pt-[calc(var(--nav-h)+2rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:items-center">
          <Link
            href="/gallery"
            className="inline-flex w-fit items-center gap-1 text-sm text-inverse-muted hover:text-inverse-foreground lg:col-span-2"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Gallery
          </Link>
          {/* The art */}
          <div className="relative mx-auto w-full max-w-2xl">
            {isPdf ? (
              <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-white shadow-2xl">
                <iframe src={`${src}#toolbar=0`} title={artwork.title} className="h-full w-full border-0" />
                <a
                  href={src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-3 py-1.5 text-xs font-medium text-foreground"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" /> Open full size
                </a>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setZoom(true)}
                className="group relative block w-full overflow-hidden rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                aria-label="View artwork full screen"
              >
                <img
                  src={src}
                  alt={artwork.title}
                  className="mx-auto max-h-[70vh] w-auto rounded-2xl object-contain shadow-2xl"
                />
                <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs opacity-100 transition md:opacity-0 md:group-hover:opacity-100 md:group-focus-visible:opacity-100">
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" /> Zoom
                </span>
              </button>
            )}
          </div>

          {/* Title block */}
          <div className="space-y-5">
            {firstWin && (
              <Link
                href={`/contest/${encodeURIComponent(firstWin.contest_slug || firstWin.contest_id)}`}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
              >
                <Trophy className="h-4 w-4" aria-hidden="true" />
                {firstWin.rank ? `${ordinal(firstWin.rank)} place` : 'Winner'} · {firstWin.contest_title}
              </Link>
            )}

            <h1 className="text-3xl font-extrabold leading-tight md:text-4xl text-balance">{artwork.title}</h1>

            {creator?.username && (
              <Link href={artistHref(creator.username)} className="group inline-flex items-center gap-3">
                <Avatar className="h-11 w-11 ring-2 ring-white/20">
                  <AvatarImage src={creator.avatar_url ?? undefined} alt="" />
                  <AvatarFallback className="bg-white/10 text-inverse-foreground">
                    {creator.username.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span>
                  <span className="block font-semibold group-hover:underline">@{creator.username}</span>
                  <span className="block text-xs text-inverse-muted">View portfolio</span>
                </span>
              </Link>
            )}

            {firstWin?.brand_name && (
              <p className="flex items-center gap-2 text-sm text-inverse-muted">
                <ShieldCheck className="h-4 w-4 text-success-strong" aria-hidden="true" />
                Officially licensed by{' '}
                {firstWin.brand_slug ? (
                  <Link href={`/brand/${firstWin.brand_slug}`} className="font-medium text-inverse-foreground hover:underline">
                    {firstWin.brand_name}
                  </Link>
                ) : (
                  <span className="font-medium text-inverse-foreground">{firstWin.brand_name}</span>
                )}
              </p>
            )}

            {/* Clickable chips */}
            {(categories.length > 0 || tags.length > 0) && (
              <ul className="flex flex-wrap gap-2 text-sm">
                {categories.map((c) => (
                  <li key={c.id}>
                    <Link href={`/gallery?category=${encodeURIComponent(c.slug)}`} className="inline-flex rounded-full bg-white/10 px-3 py-1 hover:bg-white/20">
                      {c.name}
                    </Link>
                  </li>
                ))}
                {tags.map((t) => (
                  <li key={t.id}>
                    <Link
                      href={`/gallery?tag=${encodeURIComponent(t.slug || t.name)}`}
                      className="inline-flex rounded-full border border-white/20 px-3 py-1 text-inverse-muted hover:bg-white/10 hover:text-inverse-foreground"
                    >
                      #{t.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <ArtworkActions artwork={artwork} cheapest={cheapest} />

            <dl className="grid grid-cols-3 gap-3 border-t border-white/10 pt-4 text-sm">
              <div>
                <dt className="text-inverse-muted">Favourites</dt>
                <dd className="font-semibold">{(artwork.favorites_count ?? 0).toLocaleString()}</dd>
              </div>
              <div>
                <dt className="text-inverse-muted">Views</dt>
                <dd className="font-semibold">{(artwork.views_count ?? 0).toLocaleString()}</dd>
              </div>
              <div>
                <dt className="text-inverse-muted">Added</dt>
                <dd className="font-semibold">{format(new Date(artwork.created_at), 'MMM d, yyyy')}</dd>
              </div>
            </dl>

            {artwork.is_owner && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 p-3 text-sm">
                <span className="text-inverse-muted">Only you see this:</span>
                {artwork.status && <Badge variant="secondary">{artwork.status}</Badge>}
                {artwork.moderation_status && <Badge variant="outline" className="border-white/30 text-inverse-foreground">{artwork.moderation_status}</Badge>}
                <Link href={`/dashboard/submissions/${artwork.id}`} className="ml-auto inline-flex items-center gap-1 font-medium hover:underline">
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Manage
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── Body ──────────────────────────────────────────────────── */}
      <div className="container grid gap-10 px-4 py-10 md:px-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-10">
          <section aria-labelledby="about-h">
            <h2 id="about-h" className="text-xl font-bold md:text-2xl">About this piece</h2>
            <p className="mt-3 whitespace-pre-line leading-7 text-foreground">
              {artwork.description || (creator?.username ? `@${creator.username} hasn't added a description.` : 'No description yet.')}
            </p>
            {wins.length > 1 && (
              <ul className="mt-4 space-y-2">
                {wins.map((w) => (
                  <li key={w.contest_id} className="flex items-center gap-2 text-sm">
                    <Medal className="h-4 w-4 text-primary" aria-hidden="true" />
                    {w.rank ? `${ordinal(w.rank)} place in ` : 'Winner of '}
                    <Link href={`/contest/${encodeURIComponent(w.contest_slug || w.contest_id)}`} className="font-medium hover:underline">
                      {w.contest_title}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="reviews-h" className="border-t pt-10">
            <h2 id="reviews-h" className="sr-only">Reviews</h2>
            <ProductReviews targetType="artwork" targetId={artwork.id} />
          </section>
        </div>

        {/* Licensing */}
        <aside id="license" className="scroll-mt-[calc(var(--nav-h)+1rem)]">
          <div className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm lg:sticky lg:top-[calc(var(--nav-h)+1rem)]">
            <div>
              <h2 className="text-lg font-semibold">License this artwork</h2>
              <p className="text-sm text-muted-foreground">
                Officially cleared{firstWin?.brand_name ? ` with ${firstWin.brand_name}` : ''}. The artist earns from every license.
              </p>
            </div>
            {tiers.length ? (
              <ul className="space-y-3">
                {tiers.map((t) => (
                  <li key={t.id} className="rounded-xl border p-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-semibold capitalize">{t.license_type}</p>
                      <p className="text-lg font-bold">{usd(t.price_usd_cents)}</p>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{LICENSE_COPY[t.license_type] ?? ''}</p>
                    <Button asChild size="sm" variant={t.license_type === 'commercial' ? 'default' : 'outline'} className="mt-3 w-full rounded-full">
                      <Link href={{ pathname: `/artwork/${artwork.id}/license`, query: { tier: t.id } }}>
                        Choose {t.license_type}
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">
                Licensing isn't open for this piece yet.{' '}
                <Link href="/contact" className="font-medium text-accent-foreground hover:underline">
                  Ask about a custom license
                </Link>
                .
              </p>
            )}
          </div>
        </aside>
      </div>

      <MoreArtworks
        artwork={artwork}
        brandId={firstWin?.brand_id ?? null}
        brandKey={firstWin?.brand_slug || firstWin?.brand_id || null}
        brandName={firstWin?.brand_name ?? null}
      />

      {!isPdf && src && (
        <Lightbox
          images={[{ src, alt: artwork.title }]}
          index={zoom ? 0 : null}
          onIndexChange={() => {}}
          onClose={() => setZoom(false)}
        />
      )}
    </div>
  );
}

/** Favourite, share, license — the actions people come for. */
function ArtworkActions({ artwork, cheapest }: { artwork: Artwork; cheapest: number | null }) {
  const { user } = useAuth();
  const requireSignIn = useRequireSignIn();
  const { data: favorited } = useIsArtworkFavoritedQuery(artwork.id, { skip: !user });
  const [toggle, { isLoading }] = useToggleFavoriteMutation();
  // Local copy so the heart and count react immediately.
  const [fav, setFav] = useState<boolean | undefined>(undefined);
  const [count, setCount] = useState(artwork.favorites_count ?? 0);
  useEffect(() => setFav(favorited), [favorited]);
  useEffect(() => setCount(artwork.favorites_count ?? 0), [artwork.favorites_count]);

  const onFavourite = () =>
    requireSignIn(async () => {
      const next = !fav;
      setFav(next);
      setCount((c) => Math.max(0, c + (next ? 1 : -1)));
      try {
        const r = await toggle(artwork.id).unwrap();
        setFav(r.isFavorited);
        if (typeof r.favorites_count === 'number') setCount(r.favorites_count);
      } catch {
        setFav(!next);
        setCount((c) => Math.max(0, c + (next ? -1 : 1)));
        toast({ title: "Couldn't save your favourite. Try again.", variant: 'destructive' });
      }
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      {cheapest !== null && (
        <Button asChild size="lg" className="rounded-full">
          <a href="#license">License from {usd(cheapest)}</a>
        </Button>
      )}
      <Button
        size="lg"
        variant="outline"
        onClick={onFavourite}
        disabled={isLoading}
        aria-pressed={!!fav}
        className={cn(
          'rounded-full border-white/30 bg-transparent text-inverse-foreground hover:bg-white/10',
          fav && 'border-primary bg-primary/20'
        )}
      >
        <Heart className={cn('h-4 w-4', fav && 'fill-primary text-primary')} aria-hidden="true" />
        {count.toLocaleString()}
        <span className="sr-only">{fav ? 'Remove from favourites' : 'Add to favourites'}</span>
      </Button>
      <ShareButton
        title={artwork.title}
        size="lg"
        className="rounded-full border-white/30 bg-transparent text-inverse-foreground hover:bg-white/10"
      />
    </div>
  );
}

function MoreArtworks({
  artwork,
  brandId,
  brandKey,
  brandName,
}: {
  artwork: Artwork;
  brandId: string | null;
  brandKey: string | null;
  brandName: string | null;
}) {
  const creator = artwork.creator;
  const category = artwork.categories?.[0];
  const { data: byArtist, isLoading: l1 } = useGetArtworksQuery({ creator: creator?.id, limit: 13, sort: 'popular' }, { skip: !creator?.id });
  const { data: byBrand, isLoading: l2 } = useGetArtworksQuery({ brand: brandId ?? undefined, limit: 13, sort: 'popular' }, { skip: !brandId });
  const { data: similar, isLoading: l3 } = useGetArtworksQuery({ category: category?.slug, limit: 13, sort: 'popular' }, { skip: !category });

  const seen = new Set<string>([artwork.id]);
  const take = (list?: { artworks: any[] }) =>
    (list?.artworks ?? []).filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true))).slice(0, 12);
  const artistList = take(byArtist);
  const brandList = take(byBrand);
  const similarList = take(similar);
  const sk = Array.from({ length: 6 }).map((_, i) => <RailItem key={i}><ArtworkCardSkeleton /></RailItem>);

  return (
    <div className="container space-y-10 px-4 pb-14 md:px-6">
      <ExploreRail
        title={creator?.username ? `More from @${creator.username}` : 'More from this artist'}
        href={creator?.username ? artistHref(creator.username) : undefined}
        seeAllLabel="Portfolio"
        loading={l1}
        isEmpty={!artistList.length}
        skeleton={sk}
      >
        {artistList.map((a) => <RailItem key={a.id}><ArtworkCard artwork={a} /></RailItem>)}
      </ExploreRail>
      <ExploreRail
        title={brandName ? `More ${brandName} fan art` : 'More from this brand'}
        href={brandKey ? `/gallery?brand=${encodeURIComponent(brandKey)}` : undefined}
        loading={l2}
        isEmpty={!brandList.length}
        skeleton={sk}
      >
        {brandList.map((a) => <RailItem key={a.id}><ArtworkCard artwork={a} /></RailItem>)}
      </ExploreRail>
      <ExploreRail
        title={category ? `More ${category.name}` : 'More like this'}
        href={category ? `/gallery?category=${encodeURIComponent(category.slug)}` : '/gallery'}
        loading={l3}
        isEmpty={!similarList.length}
        skeleton={sk}
      >
        {similarList.map((a) => <RailItem key={a.id}><ArtworkCard artwork={a} /></RailItem>)}
      </ExploreRail>
    </div>
  );
}

function ArtworkSkeleton() {
  return (
    <div role="status" aria-label="Loading artwork">
      <div className="bg-inverse">
        <div className="container grid gap-8 px-4 pb-10 pt-[calc(var(--nav-h)+1.5rem)] md:px-6 lg:grid-cols-[1fr_440px]">
          <Skeleton className="mx-auto aspect-[4/5] w-full max-w-xl rounded-2xl bg-white/10" />
          <div className="space-y-4">
            <Skeleton className="h-8 w-48 bg-white/10" />
            <Skeleton className="h-12 w-4/5 bg-white/10" />
            <Skeleton className="h-11 w-56 bg-white/10" />
            <Skeleton className="h-11 w-full bg-white/10" />
          </div>
        </div>
      </div>
    </div>
  );
}
