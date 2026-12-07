'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  Eye,
  Images,
  Layers,
  Lock,
  Medal,
  Trophy,
  Users,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { sanitizeRichHtml } from '@/lib/utils/rich-text';
import { contestHref } from '@/lib/links';
import { loginWithReturnTo } from '@/lib/auth/redirect';
import { PHASE_META, formatPrizePool, getContestPhase, type ContestPhase } from '@/lib/contests/phase';
import { countdownParts } from '@/lib/explore/deadline';
import { useAuth } from '@/store/AuthContext';
import {
  useGetContestQuery,
  useGetContestsByStatusQuery,
  useGetMyContestEntriesQuery,
  type ContestDetail,
} from '@/services/api/contestsApi';

import { FollowBrandButton } from '@/components/brands/follow-brand-button';
import { NotifyMeButton } from '@/components/contests/notify-me-button';
import { ShareButton } from '@/components/content/share-button';
import { SectionNav } from '@/components/content/section-nav';
import { Lightbox } from '@/components/content/lightbox';
import { ExploreRail, RailItem } from '@/components/explore/explore-rail';
import { ContestCard, ContestCardSkeleton } from '@/components/explore/explore-cards';

/**
 * Contest page, laid out like a Moctale content page:
 *   backdrop hero (artwork + title + clickable brand/meta chips)
 *   → actions up front (submit / notify / see winners, share, follow brand)
 *   → sticky in-page sections (overview, prizes, rules, timeline, references, winners)
 *   → "more like this" rails.
 * On desktop the action card stays beside the content; on phones it becomes a
 * bar pinned to the bottom of the screen.
 */

const ACTIVE_ENTRY_STATUSES = ['pending', 'approved', 'winner'];

const isImageUrl = (s: unknown): s is string => {
  if (typeof s !== 'string' || !s.trim()) return false;
  if (s.startsWith('/')) return true;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
};

const asArray = (v: unknown): any[] => {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') {
    try {
      const p = JSON.parse(v || '[]');
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  }
  return [];
};

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null;

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]}`;

export default function ContestPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const contestKey = params.id;
  const { user } = useAuth();
  const isArtist = user?.role?.name === 'ARTIST';

  const { data: contest, isLoading, isError } = useGetContestQuery(contestKey!, { skip: !contestKey });

  // Canonical URL: /contest/<uuid> becomes /contest/<slug>.
  useEffect(() => {
    if (contest?.slug && contestKey !== contest.slug) {
      router.replace(`/contest/${contest.slug}`, { scroll: false });
    }
  }, [contest?.slug, contestKey, router]);

  const { data: myEntries } = useGetMyContestEntriesQuery(
    { contestId: contest?.id ?? '' },
    { skip: !contest?.id || !isArtist }
  );

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  if (isLoading) return <ContestPageSkeleton />;

  if (isError || !contest) {
    return (
      <div className="container flex min-h-[60vh] flex-col items-center justify-center gap-4 py-20 text-center">
        <Trophy className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
        <h1 className="text-2xl font-bold">Contest not found</h1>
        <p className="max-w-md text-muted-foreground">
          It may have been removed, or the link is wrong. Plenty of others are open right now.
        </p>
        <Button asChild>
          <Link href="/explore/contests">Browse contests</Link>
        </Button>
      </div>
    );
  }

  return (
    <ContestContent
      contest={contest}
      now={now}
      user={!!user}
      isArtist={isArtist}
      entriesUsed={(myEntries?.entries ?? []).filter((e) => ACTIVE_ENTRY_STATUSES.includes(e.entry_status)).length}
      lightboxIndex={lightboxIndex}
      setLightboxIndex={setLightboxIndex}
    />
  );
}

function ContestContent({
  contest,
  now,
  user,
  isArtist,
  entriesUsed,
  lightboxIndex,
  setLightboxIndex,
}: {
  contest: ContestDetail;
  now: number;
  user: boolean;
  isArtist: boolean;
  entriesUsed: number;
  lightboxIndex: number | null;
  setLightboxIndex: (i: number | null) => void;
}) {
  const phase = getContestPhase(contest, now);
  const meta = PHASE_META[phase];
  const brand = contest.brand ?? (contest.brand_name ? {
    id: contest.brand_id,
    name: contest.brand_name,
    slug: contest.brand_slug ?? '',
    logo_url: contest.brand_logo ?? null,
    banner_url: null,
    followers_count: 0,
  } : null);

  const prizes = useMemo(
    () => [...asArray(contest.prizes)].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)),
    [contest.prizes]
  );
  const hero = isImageUrl(contest.hero_image) ? contest.hero_image : null;
  const references: string[] = asArray(contest.gallery)
    .map((g) => (typeof g === 'string' ? g : g?.url))
    .filter(isImageUrl);
  const lightboxImages = [
    ...(hero ? [{ src: hero, alt: contest.title }] : []),
    ...references.map((src, i) => ({ src, alt: `${contest.title} reference ${i + 1}` })),
  ];
  const winners = contest.winners ?? [];
  const maxEntries = contest.max_entries_per_user ?? 1;
  const atCap = isArtist && entriesUsed >= maxEntries;
  const description = sanitizeRichHtml(contest.description);
  const rules = sanitizeRichHtml(contest.rules);

  const sections = [
    { id: 'overview', label: 'Overview' },
    ...(prizes.length ? [{ id: 'prizes', label: 'Prizes' }] : []),
    { id: 'rules', label: 'Rules' },
    { id: 'timeline', label: 'Timeline' },
    ...(references.length ? [{ id: 'references', label: 'References' }] : []),
    ...(phase === 'completed' || winners.length ? [{ id: 'winners', label: 'Winners' }] : []),
  ];

  const action = (
    <PrimaryAction
      contest={contest}
      phase={phase}
      user={user}
      isArtist={isArtist}
      atCap={atCap}
      hasWinners={winners.length > 0}
    />
  );

  return (
    <div className="pb-28 lg:pb-0">
      {/* ── Backdrop hero ─────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-inverse text-inverse-foreground">
        {hero && (
          <img
            src={hero}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-inverse/40 via-inverse/70 to-inverse" />

        <div className="container relative grid gap-8 px-4 pb-8 pt-[calc(var(--nav-h)+1.5rem)] md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] md:items-center md:px-6 md:pb-12 md:pt-[calc(var(--nav-h)+2.5rem)]">
          {/* Artwork (tap to zoom) */}
          <button
            type="button"
            onClick={() => lightboxImages.length && setLightboxIndex(0)}
            className="group relative order-first aspect-video overflow-hidden rounded-2xl bg-white/5 shadow-2xl ring-1 ring-white/10 md:order-last"
            aria-label={hero ? 'View contest artwork full screen' : undefined}
            disabled={!hero}
          >
            {hero ? (
              <img src={hero} alt={contest.title} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
            ) : (
              <span className="flex h-full items-center justify-center">
                <Trophy className="h-14 w-14 text-white/40" aria-hidden="true" />
              </span>
            )}
            {references.length > 0 && (
              <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs">
                <Images className="h-3.5 w-3.5" aria-hidden="true" /> {references.length + (hero ? 1 : 0)}
              </span>
            )}
          </button>

          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={meta.badge}>{meta.label}</Badge>
              {typeof contest.view_count === 'number' && contest.view_count > 0 && (
                <span className="inline-flex items-center gap-1 text-xs text-inverse-muted">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" /> {contest.view_count.toLocaleString()} views
                </span>
              )}
            </div>

            <h1 className="text-3xl font-extrabold leading-tight md:text-5xl text-balance">{contest.title}</h1>

            {brand && (
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href={brand.slug ? `/brand/${brand.slug}` : '#'}
                  className="group inline-flex items-center gap-2.5"
                >
                  <span className="h-9 w-9 overflow-hidden rounded-full bg-white/10 ring-1 ring-white/20">
                    {brand.logo_url && <img src={brand.logo_url} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span>
                    <span className="block text-xs text-inverse-muted">Official contest by</span>
                    <span className="font-semibold group-hover:underline">{brand.name}</span>
                  </span>
                </Link>
                {brand.id && (
                  <FollowBrandButton
                    brandId={brand.id}
                    brandName={brand.name}
                    className="rounded-full"
                    variantWhenFollowing="secondary"
                  />
                )}
              </div>
            )}

            {/* Meta chips — every one of them goes somewhere */}
            <ul className="flex flex-wrap gap-2 text-sm">
              <MetaChip icon={Trophy}>{formatPrizePool(prizes)} prize pool</MetaChip>
              <MetaChip icon={Users}>{(contest.entry_count ?? 0).toLocaleString()} entries</MetaChip>
              {phase === 'upcoming' ? (
                <MetaChip icon={CalendarDays}>Opens {fmtDate(contest.start_date)}</MetaChip>
              ) : (
                <MetaChip icon={Clock}>
                  {phase === 'open' ? 'Closes' : 'Closed'} {fmtDate(contest.submission_end_date)}
                </MetaChip>
              )}
              <MetaChip icon={Layers}>Up to {maxEntries} {maxEntries === 1 ? 'entry' : 'entries'} each</MetaChip>
              {(contest.categories ?? []).map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/gallery?category=${encodeURIComponent(c.slug)}`}
                    className="inline-flex items-center rounded-full border border-white/20 px-3 py-1 hover:bg-white/10"
                  >
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>

            {/* Phone/tablet: actions right here, under the title */}
            <div className="flex flex-wrap items-center gap-2 lg:hidden">
              <ShareButton title={contest.title} variant="outline" className="rounded-full border-white/30 bg-transparent text-inverse-foreground hover:bg-white/10" />
            </div>
          </div>
        </div>
      </section>

      {/* ── Body ──────────────────────────────────────────────────── */}
      <div className="container grid gap-10 px-4 py-8 md:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-12">
          <SectionNav sections={sections} />

          <Section id="overview" title="Overview">
            {description ? (
              <div className="rich-text" dangerouslySetInnerHTML={{ __html: description }} />
            ) : (
              <p className="text-muted-foreground">
                {brand?.name ?? 'The brand'} hasn't added a brief yet. Check the rules and references below.
              </p>
            )}
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <WinCard title="Cash prizes" body={prizes.length ? `${formatPrizePool(prizes)} across ${prizes.length} ${prizes.length === 1 ? 'winner' : 'winners'}` : 'Announced by the brand'} />
              <WinCard title="Official licensing" body="Winning designs are licensed by the brand, with royalties." />
              <WinCard title="Real merch" body="Selected art can be produced and sold as official products." />
            </div>
          </Section>

          {prizes.length > 0 && (
            <Section id="prizes" title="Prizes">
              <ol className="grid gap-3 sm:grid-cols-3">
                {prizes.map((p: any, i: number) => (
                  <li
                    key={`${p.rank}-${i}`}
                    className={cn(
                      'rounded-2xl border p-5',
                      p.rank === 1 ? 'border-primary/40 bg-primary-subtle sm:col-span-3 md:col-span-1' : 'bg-card'
                    )}
                  >
                    <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                      <Medal className={cn('h-4 w-4', p.rank === 1 ? 'text-primary' : 'text-muted-foreground')} aria-hidden="true" />
                      {p.rank === 1 ? 'Grand prize' : `${ordinal(Number(p.rank) || i + 1)} place`}
                    </div>
                    <p className="mt-2 text-2xl font-bold">
                      {p.amount_usd ? `$${Number(p.amount_usd).toLocaleString('en-US')}` : p.type ?? 'Prize'}
                    </p>
                    {p.description && <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>}
                  </li>
                ))}
              </ol>
            </Section>
          )}

          <Section id="rules" title="Rules">
            {rules ? (
              <div className="rich-text" dangerouslySetInnerHTML={{ __html: rules }} />
            ) : (
              <ul className="space-y-2.5">
                {[
                  'Your artwork must be 100% original: no AI generation, tracing or copied work.',
                  `Up to ${maxEntries} ${maxEntries === 1 ? 'entry' : 'entries'} per artist${isArtist ? ` (you've used ${entriesUsed})` : ''}.`,
                  'No NSFW, violent, hateful or brand-damaging content.',
                  `Entries close ${fmtDate(contest.submission_end_date) ?? 'at the deadline'}.`,
                ].map((r) => (
                  <li key={r} className="flex gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-strong" aria-hidden="true" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section id="timeline" title="Timeline">
            <Timeline contest={contest} phase={phase} />
          </Section>

          {references.length > 0 && (
            <Section id="references" title="Brand references" subtitle="Official material to work from. Tap to zoom.">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {references.map((src, i) => (
                  <button
                    key={`${src}-${i}`}
                    type="button"
                    onClick={() => setLightboxIndex(i + (hero ? 1 : 0))}
                    className="group aspect-video overflow-hidden rounded-xl border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`View reference ${i + 1} full screen`}
                  >
                    <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                  </button>
                ))}
              </div>
            </Section>
          )}

          {(phase === 'completed' || winners.length > 0) && (
            <Section id="winners" title="Winners">
              {winners.length ? (
                <ol className="grid grid-cols-2 gap-4 md:grid-cols-3">
                  {winners.map((w) => (
                    <li key={w.artwork_id}>
                      <Link href={`/artwork/${w.artwork_id}`} className="group block">
                        <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-muted">
                          {(w.thumbnail_url || w.file_url) && (
                            <img src={(w.thumbnail_url || w.file_url)!} alt={w.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                          )}
                          {w.rank && (
                            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">
                              <Medal className="h-3 w-3" aria-hidden="true" /> {ordinal(w.rank)}
                            </span>
                          )}
                        </div>
                        <p className="mt-2 line-clamp-1 font-medium">{w.title}</p>
                        {w.creator_username && <p className="text-sm text-muted-foreground">@{w.creator_username}</p>}
                      </Link>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="rounded-xl border bg-muted/40 p-5 text-muted-foreground">
                  Winners have been picked. Their artwork appears here once {brand?.name ?? 'the brand'} finishes licensing it.
                </p>
              )}
            </Section>
          )}
        </div>

        {/* Desktop action card */}
        <aside className="hidden lg:block">
          <div className="sticky top-[calc(var(--nav-h)+1rem)] space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
            <div>
              <p className="text-sm text-muted-foreground">Prize pool</p>
              <p className="text-3xl font-bold text-accent-foreground">{formatPrizePool(prizes)}</p>
            </div>
            <Countdown contest={contest} phase={phase} now={now} />
            {action}
            {isArtist && phase === 'open' && (
              <p className="text-center text-xs text-muted-foreground">
                {entriesUsed} of {maxEntries} {maxEntries === 1 ? 'entry' : 'entries'} used
              </p>
            )}
            <div className="flex gap-2 border-t pt-4">
              <ShareButton title={contest.title} className="flex-1" />
            </div>
          </div>
        </aside>
      </div>

      <MoreContests contest={contest} brandName={brand?.name} />

      {/* Phone action bar (sits above the bottom nav for signed-in users) */}
      <div
        className={cn(
          'fixed inset-x-0 z-40 border-t bg-background/95 px-4 py-3 backdrop-blur lg:hidden',
          user ? 'bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-0' : 'bottom-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]'
        )}
      >
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{formatPrizePool(prizes)}</p>
            <p className="truncate text-xs text-muted-foreground">
              {phase === 'open'
                ? `Closes ${fmtDate(contest.submission_end_date)}`
                : phase === 'upcoming'
                  ? `Opens ${fmtDate(contest.start_date)}`
                  : meta.label}
            </p>
          </div>
          <div className="shrink-0">{action}</div>
        </div>
      </div>

      <Lightbox
        images={lightboxImages}
        index={lightboxIndex}
        onIndexChange={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
      />
    </div>
  );
}

/* ── Pieces ────────────────────────────────────────────────────────── */

function MetaChip({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1">
      <Icon className="h-3.5 w-3.5 text-inverse-muted" aria-hidden="true" />
      {children}
    </li>
  );
}

function Section({
  id,
  title,
  subtitle,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-[calc(var(--nav-h)+4rem)]">
      <h2 id={`${id}-h`} className="text-xl font-bold md:text-2xl">
        {title}
      </h2>
      {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function WinCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

function Countdown({ contest, phase, now }: { contest: ContestDetail; phase: ContestPhase; now: number }) {
  const target = phase === 'open' ? contest.submission_end_date : phase === 'upcoming' ? contest.start_date : null;
  if (!target) return null;
  const left = countdownParts(target, now);
  return (
    <div>
      <p className="mb-2 text-sm text-muted-foreground">{phase === 'open' ? 'Time left to enter' : 'Opens in'}</p>
      <div className="grid grid-cols-3 gap-2" aria-live="off">
        {[
          [left.days, 'days'],
          [left.hours, 'hrs'],
          [left.minutes, 'min'],
        ].map(([v, l]) => (
          <div key={l as string} className="rounded-lg bg-muted px-2 py-2 text-center">
            <div className="text-2xl font-bold tabular-nums leading-none">{String(v).padStart(2, '0')}</div>
            <div className="mt-1 text-[11px] uppercase tracking-wide text-muted-foreground">{l}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** The one thing to do on this contest right now, for this visitor. */
function PrimaryAction({
  contest,
  phase,
  user,
  isArtist,
  atCap,
  hasWinners,
}: {
  contest: ContestDetail;
  phase: ContestPhase;
  user: boolean;
  isArtist: boolean;
  atCap: boolean;
  hasWinners: boolean;
}) {
  const full = 'w-full rounded-full';
  if (phase === 'upcoming') {
    return <NotifyMeButton contestId={contest.id} contestTitle={contest.title} size="lg" className={full} label="Notify me when it opens" />;
  }
  if (phase === 'open') {
    if (!user) {
      return (
        <Button asChild size="lg" className={full}>
          <Link href={loginWithReturnTo(contestHref(contest))}>
            Log in to enter <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      );
    }
    if (!isArtist) {
      return (
        <Button size="lg" variant="outline" className={full} disabled>
          <Lock className="h-4 w-4" aria-hidden="true" /> Artist accounts only
        </Button>
      );
    }
    if (atCap) {
      return (
        <Button size="lg" variant="outline" className={full} disabled>
          All entries used
        </Button>
      );
    }
    return (
      <Button asChild size="lg" className={full}>
        <Link href={`/dashboard/artworks/new?contest=${contest.id}`}>
          Submit your art <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
        </Link>
      </Button>
    );
  }
  if (hasWinners) {
    return (
      <Button asChild size="lg" className={full}>
        <a href="#winners">
          <Trophy className="h-4 w-4" aria-hidden="true" /> See the winners
        </a>
      </Button>
    );
  }
  return (
    <Button size="lg" variant="outline" className={full} disabled>
      {phase === 'judging' ? 'Judging in progress' : 'Entries closed'}
    </Button>
  );
}

function Timeline({ contest, phase }: { contest: ContestDetail; phase: ContestPhase }) {
  // Which step is "now".
  const current = phase === 'upcoming' ? 0 : phase === 'open' ? 1 : phase === 'completed' ? 4 : 2;
  const steps = [
    { label: 'Entries open', date: fmtDate(contest.start_date) },
    { label: 'Entries close', date: fmtDate(contest.submission_end_date) },
    { label: 'Judging', date: contest.judging_end_date ? `Ends ${fmtDate(contest.judging_end_date)}` : 'After entries close' },
    { label: 'Winners announced', date: contest.winner_announced ? 'Announced' : 'Shortly after judging' },
  ];
  return (
    <ol className="relative space-y-6 border-l-2 border-muted pl-6">
      {steps.map((s, i) => {
        const state = i < current ? 'done' : i === current ? 'now' : 'next';
        return (
          <li key={s.label} className="relative">
            <span
              className={cn(
                'absolute -left-[33px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2',
                state === 'done' && 'border-primary bg-primary',
                state === 'now' && 'border-primary bg-background ring-4 ring-primary/20',
                state === 'next' && 'border-muted bg-background'
              )}
              aria-hidden="true"
            >
              {state === 'done' && <Check className="h-2.5 w-2.5 text-primary-foreground" />}
            </span>
            <p className={cn('font-medium', state === 'next' && 'text-muted-foreground')}>
              {s.label}
              {state === 'now' && <span className="ml-2 rounded-full bg-primary-subtle px-2 py-0.5 text-xs text-accent-foreground">Now</span>}
            </p>
            {s.date && <p className="text-sm text-muted-foreground">{s.date}</p>}
          </li>
        );
      })}
    </ol>
  );
}

function MoreContests({ contest, brandName }: { contest: ContestDetail; brandName?: string | undefined }) {
  const { data: brandData, isLoading: brandLoading } = useGetContestsByStatusQuery({
    status: 'live',
    brand_id: contest.brand_id,
    sort: 'submission_end_date',
    order: 'asc',
    limit: 12,
  });
  const { data: openData, isLoading: openLoading } = useGetContestsByStatusQuery({
    status: 'live',
    sort: 'submission_end_date',
    order: 'asc',
    limit: 20,
  });
  const fromBrand = (brandData?.contests ?? []).filter(
    (c) => c.id !== contest.id && ['open', 'upcoming'].includes(getContestPhase(c))
  );
  const shown = new Set([contest.id, ...fromBrand.map((c) => c.id)]);
  const others = (openData?.contests ?? []).filter((c) => !shown.has(c.id) && getContestPhase(c) === 'open');
  const brandLite = contest.brand ?? undefined;

  return (
    <div className="container space-y-10 px-4 pb-12 md:px-6">
      <ExploreRail
        title={`More from ${brandName ?? 'this brand'}`}
        href={contest.brand?.slug ? `/brand/${contest.brand.slug}` : undefined}
        seeAllLabel="Brand page"
        loading={brandLoading}
        isEmpty={!fromBrand.length}
        skeleton={Array.from({ length: 3 }).map((_, i) => <RailItem key={i}><ContestCardSkeleton /></RailItem>)}
      >
        {fromBrand.map((c) => (
          <RailItem key={c.id}>
            <ContestCard contest={c} brand={brandLite} />
          </RailItem>
        ))}
      </ExploreRail>
      <ExploreRail
        title="Other contests closing soon"
        href="/explore/contests"
        loading={openLoading}
        isEmpty={!others.length}
        skeleton={Array.from({ length: 3 }).map((_, i) => <RailItem key={i}><ContestCardSkeleton /></RailItem>)}
      >
        {others.slice(0, 12).map((c) => (
          <RailItem key={c.id}>
            <ContestCard contest={c} brand={c.brand_name ? { id: c.brand_id, name: c.brand_name, slug: c.brand_slug ?? '', logo_url: c.brand_logo ?? null } : undefined} />
          </RailItem>
        ))}
      </ExploreRail>
    </div>
  );
}

function ContestPageSkeleton() {
  return (
    <div role="status" aria-label="Loading contest">
      <div className="bg-inverse">
        <div className="container grid gap-8 px-4 pb-10 pt-[calc(var(--nav-h)+1.5rem)] md:grid-cols-[1fr_420px] md:px-6">
          <div className="space-y-4">
            <Skeleton className="h-6 w-32 bg-white/10" />
            <Skeleton className="h-12 w-4/5 bg-white/10" />
            <Skeleton className="h-9 w-56 bg-white/10" />
            <Skeleton className="h-8 w-full bg-white/10" />
          </div>
          <Skeleton className="order-first aspect-video rounded-2xl bg-white/10 md:order-last" />
        </div>
      </div>
      <div className="container grid gap-10 px-4 py-8 md:px-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
        <Skeleton className="hidden h-80 rounded-2xl lg:block" />
      </div>
    </div>
  );
}
