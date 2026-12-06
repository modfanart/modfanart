'use client';

import Link from 'next/link';
import { Eye, Heart, Trophy, Users } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { artistHref, contestHref } from '@/lib/links';
import { formatPrizePool, getContestPhase, PHASE_META } from '@/lib/contests/phase';
import { timeLeftLabel, urgencyOf, URGENCY_CLASSES } from '@/lib/explore/deadline';
import type { Contest } from '@/services/api/contestsApi';
import type { ArtworkListItem } from '@/services/api/artworkApi';
import type { Brand } from '@/services/api/brands';
import { FollowBrandButton } from '@/components/brands/follow-brand-button';
import { NotifyMeButton } from '@/components/contests/notify-me-button';

export type BrandLite = Pick<Brand, 'id' | 'name' | 'slug' | 'logo_url'>;

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

function initials(s?: string | null) {
  return (s ?? '?').replace(/^@/, '').slice(0, 2).toUpperCase();
}

/* ─── Contest (closing soon) ─────────────────────────────────────────── */

export function ContestCard({
  contest,
  brand,
  className,
}: {
  contest: Contest;
  brand?: BrandLite | undefined;
  /** Rails use a fixed width; grids pass "w-full". */
  className?: string | undefined;
}) {
  const phase = getContestPhase(contest);
  const urgency = urgencyOf(contest.submission_end_date);
  // Open: colour-coded time left. Upcoming: opening date. Otherwise: phase.
  const pill =
    phase === 'open'
      ? { text: timeLeftLabel(contest.submission_end_date), cls: URGENCY_CLASSES[urgency] }
      : phase === 'upcoming'
        ? {
            text: `Opens ${new Date(contest.start_date).toLocaleDateString('en', { month: 'short', day: 'numeric' })}`,
            cls: 'bg-info-subtle text-info',
          }
        : { text: PHASE_META[phase].label, cls: 'bg-background/90 text-foreground' };
  return (
    <Link
      href={contestHref(contest)}
      className={cn(
        'group block w-[260px] overflow-hidden rounded-xl border bg-card transition hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-[280px]',
        className
      )}
    >
      <div className="relative h-36 bg-primary-subtle">
        {contest.hero_image ? (
          <img
            src={contest.hero_image}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Trophy className="h-10 w-10 text-accent-foreground/60" aria-hidden="true" />
          </div>
        )}
        <span className={cn('absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-xs font-semibold', pill.cls)}>
          {pill.text}
        </span>
      </div>
      <div className="space-y-1.5 p-3.5">
        <h3 className="line-clamp-1 font-semibold">{contest.title}</h3>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          {brand?.logo_url ? (
            <img src={brand.logo_url} alt="" className="h-4 w-4 rounded-sm object-cover" />
          ) : null}
          <span className="line-clamp-1">{brand?.name ?? 'Official contest'}</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="font-semibold text-accent-foreground">{formatPrizePool(contest.prizes)}</span>
          {typeof contest.entry_count === 'number' && (
            <span className="text-muted-foreground">{compact.format(Number(contest.entry_count))} entries</span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function ContestCardSkeleton({ className }: { className?: string } = {}) {
  return (
    <div className={cn('w-[260px] overflow-hidden rounded-xl border sm:w-[280px]', className)}>
      <Skeleton className="h-36 w-full rounded-none" />
      <div className="space-y-2 p-3.5">
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  );
}

/* ─── Fan art (poster) ───────────────────────────────────────────────── */

export function ArtworkCard({ artwork, className }: { artwork: ArtworkListItem; className?: string }) {
  const src = artwork.thumbnail_url || artwork.file_url;
  const creator = artwork.creator;
  return (
    <Link
      href={`/artwork/${artwork.id}`}
      className={cn('group block w-[160px] focus-visible:outline-none sm:w-[180px]', className)}
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-muted ring-offset-2 group-focus-visible:ring-2 group-focus-visible:ring-ring">
        {src ? (
          <img
            src={src}
            alt={artwork.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : null}
        <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-xs font-medium backdrop-blur">
          <Heart className="h-3 w-3 text-primary" aria-hidden="true" />
          {compact.format(artwork.favorites_count ?? 0)}
          <span className="sr-only">favourites</span>
        </span>
      </div>
      <p className="mt-2 line-clamp-1 text-sm font-medium">{artwork.title}</p>
      {creator?.username && (
        <p className="line-clamp-1 text-xs text-muted-foreground">@{creator.username}</p>
      )}
    </Link>
  );
}

export function ArtworkCardSkeleton() {
  return (
    <div className="w-[160px] sm:w-[180px]">
      <Skeleton className="aspect-[4/5] w-full rounded-xl" />
      <Skeleton className="mt-2 h-4 w-3/4" />
      <Skeleton className="mt-1 h-3 w-1/2" />
    </div>
  );
}

/* ─── Artist ─────────────────────────────────────────────────────────── */

export function ArtistCard({
  artist,
}: {
  artist: { id: string; username: string; avatar_url?: string | null; bio?: string | null };
}) {
  return (
    <Link
      href={artistHref(artist.username)}
      className="flex w-[120px] flex-col items-center gap-2 rounded-xl p-2 text-center transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Avatar className="h-20 w-20 ring-2 ring-primary/20">
        <AvatarImage src={artist.avatar_url ?? undefined} alt="" />
        <AvatarFallback className="bg-primary-subtle text-accent-foreground">
          {initials(artist.username)}
        </AvatarFallback>
      </Avatar>
      <span className="line-clamp-1 w-full text-sm font-medium">@{artist.username}</span>
      <span className="text-xs text-accent-foreground">View portfolio</span>
    </Link>
  );
}

export function ArtistCardSkeleton() {
  return (
    <div className="flex w-[120px] flex-col items-center gap-2 p-2">
      <Skeleton className="h-20 w-20 rounded-full" />
      <Skeleton className="h-4 w-20" />
    </div>
  );
}

/* ─── Brand with Follow ──────────────────────────────────────────────── */

export function BrandCard({ brand }: { brand: Brand }) {
  return (
    <div className="flex w-[220px] flex-col overflow-hidden rounded-xl border bg-card">
      <Link href={`/brand/${brand.slug}`} className="group block focus-visible:outline-none">
        <div className="relative h-20 bg-primary-subtle">
          {brand.banner_url && (
            <img src={brand.banner_url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          )}
          <div className="absolute -bottom-6 left-3 h-12 w-12 overflow-hidden rounded-lg border-2 border-background bg-background">
            {brand.logo_url ? (
              <img src={brand.logo_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full items-center justify-center text-sm font-semibold text-accent-foreground">
                {initials(brand.name)}
              </span>
            )}
          </div>
        </div>
        <div className="px-3 pb-2 pt-8">
          <h3 className="line-clamp-1 font-semibold group-hover:underline">{brand.name}</h3>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Users className="h-3 w-3" aria-hidden="true" />
            {compact.format(brand.followers_count ?? 0)} followers
          </p>
        </div>
      </Link>
      <div className="mt-auto px-3 pb-3">
        <FollowBrandButton brandId={brand.id} brandName={brand.name} className="w-full rounded-full" />
      </div>
    </div>
  );
}

export function BrandCardSkeleton() {
  return (
    <div className="w-[220px] overflow-hidden rounded-xl border">
      <Skeleton className="h-20 w-full rounded-none" />
      <div className="space-y-2 p-3 pt-8">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-8 w-full rounded-full" />
      </div>
    </div>
  );
}

/* ─── Upcoming (with Notify me) ──────────────────────────────────────── */

export function UpcomingRow({
  contest,
  brand,
  interested,
}: {
  contest: Contest;
  brand?: BrandLite | undefined;
  interested: boolean;
}) {
  const opens = new Date(contest.start_date);

  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-3">
      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-primary-subtle text-accent-foreground">
        <span className="text-[11px] font-medium uppercase leading-none">
          {opens.toLocaleDateString('en', { month: 'short' })}
        </span>
        <span className="text-lg font-bold leading-tight">{opens.getDate()}</span>
      </div>
      <Link href={contestHref(contest)} className="min-w-0 flex-1 hover:underline">
        <p className="line-clamp-1 font-medium">{contest.title}</p>
        <p className="line-clamp-1 text-xs text-muted-foreground">
          {brand?.name ?? 'Official contest'} · {formatPrizePool(contest.prizes)}
        </p>
      </Link>
      <NotifyMeButton
        contestId={contest.id}
        contestTitle={contest.title}
        interested={interested}
        className="shrink-0 rounded-full"
      />
    </div>
  );
}

/* ─── Winners announced ──────────────────────────────────────────────── */

export function WinnerCard({ contest, brand }: { contest: Contest; brand?: BrandLite | undefined }) {
  return (
    <Link
      href={contestHref(contest)}
      className="flex w-[280px] items-center gap-3 rounded-xl border bg-card p-3 transition hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-primary-subtle">
        {contest.hero_image ? (
          <img src={contest.hero_image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full items-center justify-center">
            <Trophy className="h-6 w-6 text-accent-foreground" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="min-w-0">
        <p className="line-clamp-1 font-medium">{contest.title}</p>
        <p className="line-clamp-1 text-xs text-muted-foreground">{brand?.name ?? 'Official contest'}</p>
        <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-accent-foreground">
          <Eye className="h-3 w-3" aria-hidden="true" /> See the winners
        </p>
      </div>
    </Link>
  );
}
