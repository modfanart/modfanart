'use client';

// Brand manager home for the brand picked in the sidebar: the opportunity
// pipeline, entries waiting for a decision, audience numbers, and setup.
//
// Fixes over the previous version:
// - contests were fetched before the brand had loaded (brandId ''), which
//   returned *every* brand's public contests;
// - `activeOnly` is not an API parameter, so "Active campaigns" also listed
//   drafts and finished contests;
// - stat cards carried invented trends ("3 new this week", "+5 added recently");
// - the review queue read the public catalogue (see pending-entries-review.tsx).

import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  CalendarClock,
  ClipboardCheck,
  ExternalLink,
  Eye,
  FileText,
  Gavel,
  Inbox,
  Megaphone,
  Newspaper,
  Pencil,
  PlusCircle,
  Store,
  Trophy,
  Users,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AttentionCard,
  DashboardPage,
  FilterChips,
  KpiCard,
  KpiGrid,
  PageHeader,
  QuickAction,
  RankedBars,
  SetupChecklist,
  type AttentionItem,
} from '@/components/dashboard/kit';
import { PendingEntriesReview } from '@/components/submissions/pending-entries-review';
import { useActiveBrand } from '@/hooks/use-active-brand';
import { useAuth } from '@/store/AuthContext';
import {
  useGetBrandArtworksQuery,
  useGetBrandBySlugQuery,
  useGetBrandPostsQuery,
} from '@/services/api/brands';
import { useGetContestEntriesQuery, useGetContestsQuery, type Contest, type Status } from '@/services/api/contestsApi';
import { compactNumber, daysUntil, deadlineLabel, greeting } from '@/lib/dashboard/metrics';
import { cn } from '@/lib/utils';

type PipelineFilter = 'all' | 'live' | 'draft' | 'judging' | 'completed';

const CONTEST_BADGE: Record<Status, { label: string; variant: 'secondary' | 'info' | 'success' | 'warning' | 'brand' | 'outline' }> = {
  draft: { label: 'Draft', variant: 'secondary' },
  published: { label: 'Scheduled', variant: 'info' },
  live: { label: 'Live', variant: 'success' },
  judging: { label: 'Judging', variant: 'warning' },
  completed: { label: 'Completed', variant: 'brand' },
  archived: { label: 'Archived', variant: 'outline' },
};

/** Submission window progress, 0–100. */
function windowProgress(c: Contest, now = Date.now()): number {
  const start = new Date(c.start_date).getTime();
  const end = new Date(c.submission_end_date).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
}

/** Fetches one contest's pending count (limit 1, reads `total`) and reports it up. */
function PendingCounter({ contestId, onCount }: { contestId: string; onCount: (id: string, n: number) => void }) {
  const { data, isError } = useGetContestEntriesQuery({ contestId, status: 'pending', limit: 1, offset: 0 });
  useEffect(() => {
    if (typeof data?.total === 'number') onCount(contestId, data.total);
    // A role without review rights gets a 403: count it as 0 so the tile stops loading.
    else if (isError) onCount(contestId, 0);
  }, [data, isError, contestId, onCount]);
  return null;
}

export default function BrandDashboardContent() {
  const { user } = useAuth();
  const { brand: activeBrand } = useActiveBrand();
  const brandId = activeBrand?.id ?? '';
  const brandSlug = activeBrand?.slug ?? '';

  const { data: brandDetail } = useGetBrandBySlugQuery(brandSlug, { skip: !brandSlug });
  const { data: contestsData, isLoading: contestsLoading } = useGetContestsQuery(
    { brandId, limit: 100 },
    { skip: !brandId }
  );
  const { data: posts = [], isLoading: postsLoading } = useGetBrandPostsQuery(brandId, { skip: !brandId });
  const { data: storefront = [], isLoading: storefrontLoading } = useGetBrandArtworksQuery(brandId, { skip: !brandId });

  const [filter, setFilter] = useState<PipelineFilter>('all');
  const [pending, setPending] = useState<Record<string, number>>({});
  const reportPending = useCallback(
    (id: string, n: number) => setPending((p) => (p[id] === n ? p : { ...p, [id]: n })),
    []
  );

  // Guard against a stale cache entry for another brand.
  const contests = useMemo(
    () => (contestsData?.contests ?? []).filter((c) => c.brand_id === brandId),
    [contestsData, brandId]
  );
  const reviewable = useMemo(
    () => contests.filter((c) => c.status !== 'draft' && c.status !== 'archived').slice(0, 20),
    [contests]
  );

  const brand = { ...activeBrand, ...(brandDetail ?? {}) };
  const live = contests.filter((c) => c.status === 'live');
  const totalEntries = contests.reduce((s, c) => s + (c.entry_count ?? 0), 0);
  const pendingTotal = reviewable.reduce((s, c) => s + (pending[c.id] ?? 0), 0);
  const pendingKnown = reviewable.every((c) => c.id in pending);

  const counts = useMemo(
    () => ({
      all: contests.length,
      live: contests.filter((c) => c.status === 'live' || c.status === 'published').length,
      draft: contests.filter((c) => c.status === 'draft').length,
      judging: contests.filter((c) => c.status === 'judging').length,
      completed: contests.filter((c) => c.status === 'completed' || c.status === 'archived').length,
    }),
    [contests]
  );

  const pipeline = useMemo(() => {
    const match = (c: Contest) =>
      filter === 'all' ||
      (filter === 'live' && (c.status === 'live' || c.status === 'published')) ||
      (filter === 'completed' && (c.status === 'completed' || c.status === 'archived')) ||
      c.status === filter;
    const rank: Record<Status, number> = { live: 0, judging: 1, published: 2, draft: 3, completed: 4, archived: 5 };
    return contests
      .filter(match)
      .sort((a, b) => rank[a.status] - rank[b.status] || +new Date(a.submission_end_date) - +new Date(b.submission_end_date));
  }, [contests, filter]);

  const attention = useMemo<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];
    if (pendingTotal > 0) {
      items.push({
        id: 'review',
        icon: ClipboardCheck,
        tone: 'action',
        title: `${pendingTotal} entr${pendingTotal === 1 ? 'y' : 'ies'} waiting for review`,
        description: 'Artists are waiting on your decision.',
        href: '/dashboard/submissions',
        cta: 'Review',
      });
    }
    for (const c of contests) {
      const left = daysUntil(c.submission_end_date);
      if (c.status === 'live' && left != null && left < 0) {
        items.push({
          id: `judge-${c.id}`,
          icon: Gavel,
          tone: 'warning',
          title: `${c.title}: submissions have closed`,
          description: 'Move it to judging so judges can start scoring.',
          href: `/dashboard/opportunities/${c.id}/monitor`,
          cta: 'Open',
        });
      } else if (c.status === 'live' && left != null && left <= 3) {
        items.push({
          id: `closing-${c.id}`,
          icon: CalendarClock,
          tone: 'info',
          title: `${c.title} ${deadlineLabel(c.submission_end_date).toLowerCase()}`,
          description: `${c.entry_count ?? 0} entries so far. Share it to get more.`,
          href: `/contest/${c.slug}`,
          cta: 'Share',
        });
      }
      if (c.status === 'judging' && c.judging_end_date && (daysUntil(c.judging_end_date) ?? 1) < 0 && !c.winner_announced) {
        items.push({
          id: `winners-${c.id}`,
          icon: Trophy,
          tone: 'action',
          title: `${c.title}: announce the winners`,
          description: 'The judging period has ended.',
          href: `/dashboard/opportunities/${c.id}/monitor`,
          cta: 'Select',
        });
      }
    }
    const drafts = contests.filter((c) => c.status === 'draft').length;
    if (drafts) {
      items.push({
        id: 'drafts',
        icon: Pencil,
        tone: 'info',
        title: `${drafts} draft opportunit${drafts === 1 ? 'y' : 'ies'} not published`,
        description: 'Publish to start receiving entries.',
        href: '/dashboard/opportunities',
        cta: 'Finish',
      });
    }
    return items.slice(0, 6);
  }, [contests, pendingTotal]);

  if (!activeBrand) {
    // /dashboard renders BrandPending when there is no brand; this is only a guard.
    return (
      <DashboardPage>
        <Skeleton className="h-10 w-64" />
      </DashboardPage>
    );
  }

  return (
    <DashboardPage>
      {reviewable.map((c) => (
        <PendingCounter key={c.id} contestId={c.id} onCount={reportPending} />
      ))}

      <PageHeader
        eyebrow={`${greeting()}, ${user?.username ?? 'there'}`}
        title={brand.name}
        description="Opportunities, entries and your fan community at a glance."
        media={
          <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted text-lg font-semibold">
            {brand.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={brand.logo_url} alt="" className="h-full w-full object-cover" />
            ) : (
              brand.name?.slice(0, 2).toUpperCase()
            )}
          </span>
        }
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href={`/brand/${brandSlug}`} target="_blank" rel="noopener">
                <ExternalLink className="mr-2 h-4 w-4" aria-hidden="true" />
                Public page
              </Link>
            </Button>
            <Button asChild>
              <Link href="/dashboard/opportunities/new">
                <PlusCircle className="mr-2 h-4 w-4" aria-hidden="true" />
                New opportunity
              </Link>
            </Button>
          </>
        }
      />

      <SetupChecklist
        storageKey={`brand.${brandId}`}
        title={`Finish setting up ${brand.name}`}
        steps={[
          { id: 'logo', label: 'Add a logo and banner', description: 'Shown on every opportunity.', done: !!brand.logo_url && !!brand.banner_url, href: '/dashboard/profile' },
          { id: 'about', label: 'Write a brand description', description: 'Tell artists what you stand for.', done: !!brand.description, href: '/dashboard/profile' },
          { id: 'opportunity', label: 'Publish an opportunity', description: 'Start receiving fan art.', done: contests.some((c) => c.status !== 'draft'), href: '/dashboard/opportunities/new' },
          { id: 'post', label: 'Share your first post', description: 'Keep followers engaged.', done: posts.length > 0, href: '/dashboard/content' },
        ]}
      />

      <KpiGrid>
        <KpiCard
          label="Live opportunities"
          icon={Megaphone}
          loading={contestsLoading}
          value={live.length}
          hint={`${contests.length} in total`}
          href="/dashboard/opportunities"
        />
        <KpiCard
          label="Awaiting review"
          icon={Inbox}
          loading={contestsLoading || (!pendingKnown && reviewable.length > 0)}
          value={pendingTotal}
          emphasis={pendingTotal > 0}
          hint={pendingTotal ? 'Entries need a decision' : 'Nothing waiting'}
          href="/dashboard/submissions"
        />
        <KpiCard
          label="Entries received"
          icon={FileText}
          loading={contestsLoading}
          value={compactNumber(totalEntries)}
          hint="Across all opportunities"
        />
        <KpiCard
          label="Followers"
          icon={Users}
          loading={!brandDetail && !activeBrand.followers_count}
          value={compactNumber(brand.followers_count ?? 0)}
          hint={`${compactNumber(brand.views_count ?? 0)} page views`}
          href={`/brand/${brandSlug}`}
        />
      </KpiGrid>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-col gap-3 space-y-0 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle className="text-base">Opportunity pipeline</CardTitle>
              <CardDescription>Every brief, from draft to winners.</CardDescription>
            </div>
            <FilterChips
              label="Filter opportunities"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All', count: counts.all },
                { value: 'live', label: 'Open', count: counts.live },
                { value: 'judging', label: 'Judging', count: counts.judging },
                { value: 'draft', label: 'Drafts', count: counts.draft },
                { value: 'completed', label: 'Done', count: counts.completed },
              ]}
            />
          </CardHeader>
          <CardContent>
            {contestsLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : contests.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-10 text-center">
                <Megaphone className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <div>
                  <p className="font-medium">No opportunities yet</p>
                  <p className="text-sm text-muted-foreground">Launch a contest or licensing brief to start receiving fan art.</p>
                </div>
                <Button asChild>
                  <Link href="/dashboard/opportunities/new">Create opportunity</Link>
                </Button>
              </div>
            ) : pipeline.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Nothing in this stage.</p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {pipeline.slice(0, 8).map((c) => {
                  const badge = CONTEST_BADGE[c.status] ?? CONTEST_BADGE.draft;
                  const open = c.status === 'live' || c.status === 'published';
                  const pct = windowProgress(c);
                  const waiting = pending[c.id] ?? 0;
                  return (
                    <li key={c.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/dashboard/opportunities/${c.id}/monitor`} className="truncate font-medium hover:underline">
                            {c.title}
                          </Link>
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                          {waiting > 0 && (
                            <Badge variant="default" className="tabular-nums">
                              {waiting} to review
                            </Badge>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span>{c.entry_count ?? 0} entries</span>
                          <span>{open ? deadlineLabel(c.submission_end_date) : `Closed ${new Date(c.submission_end_date).toLocaleDateString()}`}</span>
                        </div>
                        {open && (
                          <div
                            className="mt-2 h-1.5 max-w-xs overflow-hidden rounded-full bg-muted"
                            role="progressbar"
                            aria-label="Submission window elapsed"
                            aria-valuenow={Math.round(pct)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <div className={cn('h-full rounded-full', pct > 85 ? 'bg-warning-strong' : 'bg-primary')} style={{ width: `${pct}%` }} />
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button size="sm" variant="outline" asChild>
                          <Link href={`/dashboard/opportunities/${c.id}/edit`} aria-label={`Edit ${c.title}`}>
                            <Pencil className="h-3.5 w-3.5 sm:mr-1.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Edit</span>
                          </Link>
                        </Button>
                        <Button size="sm" asChild>
                          <Link href={`/dashboard/opportunities/${c.id}/monitor`}>Manage</Link>
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {pipeline.length > 8 && (
              <div className="mt-3 text-center">
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/dashboard/opportunities">View all {pipeline.length}</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <AttentionCard items={attention} loading={contestsLoading} emptyText="No entries to review and no deadlines this week." />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Entries by opportunity</CardTitle>
            </CardHeader>
            <CardContent>
              {contestsLoading ? (
                <Skeleton className="h-32 w-full" />
              ) : (
                <RankedBars
                  rows={[...contests]
                    .filter((c) => (c.entry_count ?? 0) > 0)
                    .sort((a, b) => (b.entry_count ?? 0) - (a.entry_count ?? 0))
                    .slice(0, 5)
                    .map((c) => ({ id: c.id, label: c.title, value: c.entry_count ?? 0, href: `/dashboard/opportunities/${c.id}/monitor` }))}
                  format={(n) => `${n} entr${n === 1 ? 'y' : 'ies'}`}
                  emptyText="Entries will show here once artists submit."
                />
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <PendingEntriesReview brandId={brandId} title="Review queue" />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Recent posts</CardTitle>
              <CardDescription>Updates shared with your followers</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/content">Manage</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {postsLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : posts.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <Newspaper className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">Share news and drops with your fans.</p>
                <Button size="sm" variant="outline" asChild>
                  <Link href="/dashboard/content">Write a post</Link>
                </Button>
              </div>
            ) : (
              <ul className="divide-y">
                {posts.slice(0, 4).map((post) => (
                  <li key={post.id} className="flex items-center gap-3 py-2.5">
                    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                      {post.media_urls?.[0] ? (
                        <Image src={post.media_urls[0]} alt="" fill sizes="44px" className="object-cover" />
                      ) : (
                        <FileText className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{post.title || 'Untitled'}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(post.created_at).toLocaleDateString()} · {post.likes_count} likes · {post.comments_count} comments
                      </p>
                    </div>
                    {post.status !== 'published' && (
                      <Badge variant="secondary" className="capitalize">
                        {post.status}
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Storefront</CardTitle>
              <CardDescription>Artworks featured on your brand page</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/storefront">Manage</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {storefrontLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : storefront.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <Store className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">Feature licensed winners on your brand page.</p>
                <Button size="sm" variant="outline" asChild>
                  <Link href="/dashboard/storefront">Add artworks</Link>
                </Button>
              </div>
            ) : (
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {storefront.slice(0, 8).map((art) => (
                  <li key={art.id} className="space-y-1">
                    <div className="relative aspect-square overflow-hidden rounded-md bg-muted">
                      <Image src={art.preview_url || '/placeholder.svg'} alt={art.title} fill sizes="120px" className="object-cover" />
                      {art.is_featured && (
                        <Badge variant="warning" className="absolute right-1 top-1 px-1.5 py-0 text-[10px]">
                          Featured
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-xs">{art.title}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <QuickAction href="/dashboard/licensing" icon={FileText} label="Licensing" description="Agreements with winning artists" />
        <QuickAction href="/dashboard/store" icon={Store} label="Merch store" description="Products, orders and payouts" />
        <QuickAction href="/dashboard/profile" icon={Pencil} label="Brand profile" description="Logo, banner and about" />
        <QuickAction href={`/brand/${brandSlug}`} icon={Eye} label="Public page" description="See what fans see" />
      </div>
    </DashboardPage>
  );
}
