'use client';
import { artistHref } from '@/lib/links';

// Artist home: what happened in the chosen period, what needs action, how
// entries are doing, and where to go next. Everything here is real data from
// the API (the previous version read fields that the my-entries endpoint
// never returns, so it always showed zero submissions).

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Eye,
  FileSignature,
  Heart,
  ImagePlus,
  Inbox,
  Search,
  Send,
  Sparkles,
  Trophy,
  Wallet,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AttentionCard,
  DashboardPage,
  FilterChips,
  KpiCard,
  KpiGrid,
  PageHeader,
  QuickAction,
  RangePicker,
  RankedBars,
  SetupChecklist,
  TrendChartCard,
  useDashboardRange,
  type AttentionItem,
} from '@/components/dashboard/kit';
import { useConnectPayouts } from '@/components/dashboard/use-connect-payouts';
import { useAuth } from '@/store/AuthContext';
import { useGetContestsQuery, useGetMyContestEntriesQuery, type MyContestEntry } from '@/services/api/contestsApi';
import { useGetMyArtworksQuery } from '@/services/api/artworkApi';
import { useGetIssuedLicensesQuery } from '@/services/api/licenseApi';
import { useGetMyPayoutsQuery } from '@/services/api/marketplaceApi';
import { formatMoney } from '@/lib/marketplace/format';
import {
  bucketSeries,
  compactNumber,
  daysUntil,
  deadlineLabel,
  greeting,
  inRange,
  inWindow,
  percentChange,
  previousRange,
  rangeLabel,
  ratio,
} from '@/lib/dashboard/metrics';

type EntryFilter = 'all' | 'pending' | 'approved' | 'winner' | 'rejected';

const ENTRY_BADGE: Record<MyContestEntry['entry_status'], { label: string; variant: 'warning' | 'success' | 'brand' | 'destructive' }> = {
  pending: { label: 'In review', variant: 'warning' },
  approved: { label: 'Approved', variant: 'success' },
  winner: { label: 'Winner', variant: 'brand' },
  rejected: { label: 'Not accepted', variant: 'destructive' },
  disqualified: { label: 'Disqualified', variant: 'destructive' },
};

const dollars = (n: number) => formatMoney(Math.round(n * 100));

export default function ArtistDashboardContent() {
  const { user } = useAuth();
  const [range, setRange] = useDashboardRange('artist');
  const [filter, setFilter] = useState<EntryFilter>('all');
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const { data: entriesData, isLoading: entriesLoading } = useGetMyContestEntriesQuery({ limit: 200 });
  const { data: artworksData, isLoading: artworksLoading } = useGetMyArtworksQuery({ limit: 50 });
  const { data: licenses = [], isLoading: licensesLoading } = useGetIssuedLicensesQuery();
  const { data: payouts = [], isLoading: payoutsLoading } = useGetMyPayoutsQuery();
  const { data: liveData } = useGetContestsQuery({ status: 'live', limit: 12 });
  const payoutsSetup = useConnectPayouts();

  const entries = useMemo(() => entriesData?.entries ?? [], [entriesData]);
  const artworks = useMemo(() => artworksData?.artworks ?? [], [artworksData]);
  const artworkTotal = artworksData?.pagination?.total ?? artworks.length;
  const earningRows = useMemo(() => payouts.filter((p) => p.status !== 'failed'), [payouts]);

  /* ── KPIs for the selected range, with the previous period for deltas ── */
  const kpi = useMemo(() => {
    const prev = previousRange(range);
    const cur = entries.filter((e) => inRange(e.submitted_at, range));
    const before = entries.filter((e) => inWindow(e.submitted_at, prev));
    const decided = cur.filter((e) => e.entry_status !== 'pending');
    const accepted = decided.filter((e) => e.entry_status === 'approved' || e.entry_status === 'winner');
    const earned = earningRows.filter((p) => inRange(p.created_at, range)).reduce((s, p) => s + p.net_cents, 0);
    const earnedBefore = earningRows.filter((p) => inWindow(p.created_at, prev)).reduce((s, p) => s + p.net_cents, 0);
    return {
      entries: cur.length,
      entriesDelta: percentChange(cur.length, before.length),
      pending: cur.filter((e) => e.entry_status === 'pending').length,
      acceptance: ratio(accepted.length, decided.length),
      wins: cur.filter((e) => e.entry_status === 'winner').length,
      earned,
      earnedDelta: percentChange(earned, earnedBefore),
      licences: licenses.filter((l) => inRange(l.created_at, range)).length,
      views: artworks.reduce((s, a) => s + (a.views_count ?? 0), 0),
      favorites: artworks.reduce((s, a) => s + (a.favorites_count ?? 0), 0),
    };
  }, [entries, earningRows, licenses, artworks, range]);

  const series = useMemo(() => {
    const rows: { date: string; entries: number; earnings: number }[] = [
      ...entries.map((e) => ({ date: e.submitted_at, entries: 1, earnings: 0 })),
      ...earningRows.map((p) => ({ date: p.created_at, entries: 0, earnings: p.net_cents / 100 })),
    ];
    return bucketSeries(rows, (r) => r.date, { entries: (r) => r.entries, earnings: (r) => r.earnings }, range);
  }, [entries, earningRows, range]);

  /* ── Needs attention ── */
  const enteredContestIds = useMemo(() => new Set(entries.map((e) => e.contest_id)), [entries]);
  const attention = useMemo<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];
    for (const e of entries) {
      if (e.licensing_status === 'agreement_sent') {
        items.push({
          id: `agree-${e.entry_id}`,
          icon: FileSignature,
          tone: 'action',
          title: `Sign the licensing agreement for “${e.artwork_title ?? 'your artwork'}”`,
          description: `${e.contest_title} sent it to your email.`,
          href: `/dashboard/submissions/${e.artwork_id}`,
          cta: 'Details',
        });
      }
    }
    const recentRejected = entries.filter(
      (e) => (e.entry_status === 'rejected' || e.entry_status === 'disqualified') && inRange(e.submitted_at, '30d')
    );
    if (recentRejected.length) {
      items.push({
        id: 'rejected',
        icon: AlertTriangle,
        tone: 'warning',
        title: `${recentRejected.length} ${recentRejected.length === 1 ? 'entry was' : 'entries were'} not accepted this month`,
        description: 'Check the brand guidelines before resubmitting.',
        href: '/resources/guidelines',
        cta: 'Guidelines',
      });
    }
    const drafts = artworks.filter((a) => a.status === 'draft').length;
    if (drafts) {
      items.push({
        id: 'drafts',
        icon: ImagePlus,
        tone: 'info',
        title: `${drafts} ${drafts === 1 ? 'artwork is' : 'artworks are'} still a draft`,
        description: 'Publish them so brands and buyers can find them.',
        href: '/dashboard/artworks',
        cta: 'Review',
      });
    }
    if (!payoutsSetup.isLoading && !payoutsSetup.payoutsEnabled && (licenses.length > 0 || earningRows.length > 0)) {
      items.push({
        id: 'payouts',
        icon: Wallet,
        tone: 'action',
        title: 'Connect a payout account to get paid',
        description: 'You have licence earnings waiting for a Stripe account.',
        onClick: payoutsSetup.connect,
        cta: payoutsSetup.actionLabel,
      });
    }
    for (const c of liveData?.contests ?? []) {
      const left = daysUntil(c.submission_end_date);
      if (left != null && left >= 0 && left <= 3 && !enteredContestIds.has(c.id)) {
        items.push({
          id: `closing-${c.id}`,
          icon: Clock,
          tone: 'info',
          title: `${c.title} ${deadlineLabel(c.submission_end_date).toLowerCase()}`,
          description: c.brand_name ? `Open call from ${c.brand_name}` : 'Open call',
          href: `/submissions/new?contest=${c.slug}`,
          cta: 'Enter',
        });
      }
    }
    return items.slice(0, 6);
  }, [entries, artworks, licenses, earningRows, payoutsSetup, liveData, enteredContestIds]);

  /* ── Entries table ── */
  const counts = useMemo(
    () => ({
      all: entries.length,
      pending: entries.filter((e) => e.entry_status === 'pending').length,
      approved: entries.filter((e) => e.entry_status === 'approved').length,
      winner: entries.filter((e) => e.entry_status === 'winner').length,
      rejected: entries.filter((e) => e.entry_status === 'rejected' || e.entry_status === 'disqualified').length,
    }),
    [entries]
  );
  const visibleEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      const statusOk =
        filter === 'all' ||
        (filter === 'rejected' ? e.entry_status === 'rejected' || e.entry_status === 'disqualified' : e.entry_status === filter);
      const textOk = !q || `${e.artwork_title ?? ''} ${e.contest_title}`.toLowerCase().includes(q);
      return statusOk && textOk;
    });
  }, [entries, filter, query]);

  const topArtworks = useMemo(
    () =>
      [...artworks]
        .sort((a, b) => (b.views_count ?? 0) - (a.views_count ?? 0))
        .slice(0, 5)
        .map((a) => ({
          id: a.id,
          label: a.title || 'Untitled',
          value: a.views_count ?? 0,
          href: `/dashboard/submissions/${a.id}`,
          sub: `${compactNumber(a.favorites_count ?? 0)} favourites`,
        })),
    [artworks]
  );

  const openCalls = (liveData?.contests ?? []).filter((c) => !enteredContestIds.has(c.id)).slice(0, 3);

  const loading = entriesLoading || artworksLoading;
  const name = user?.username ?? 'there';

  return (
    <DashboardPage>
      <PageHeader
        eyebrow={rangeLabel(range)}
        title={`${greeting()}, ${name}`}
        description="Your entries, earnings and what needs doing next."
        actions={
          <>
            <RangePicker value={range} onChange={setRange} />
            <Button variant="outline" asChild>
              <Link href="/dashboard/artworks/new">
                <ImagePlus className="mr-2 h-4 w-4" aria-hidden="true" />
                Upload artwork
              </Link>
            </Button>
            <Button asChild>
              <Link href="/explore/contests">
                <Send className="mr-2 h-4 w-4" aria-hidden="true" />
                Enter a contest
              </Link>
            </Button>
          </>
        }
      />

      <SetupChecklist
        storageKey={`artist.${user?.id ?? ''}`}
        title="Get set up to earn from your art"
        steps={[
          { id: 'avatar', label: 'Add a profile photo', description: 'Brands see it on every entry.', done: !!user?.avatar_url, href: '/settings' },
          { id: 'upload', label: 'Upload your first artwork', description: 'Build your portfolio.', done: artworkTotal > 0, href: '/dashboard/artworks/new' },
          { id: 'enter', label: 'Enter a contest', description: 'Get in front of brands.', done: entries.length > 0, href: '/explore/contests' },
          { id: 'payouts', label: 'Connect payouts', description: 'Get paid for licences.', done: payoutsSetup.payoutsEnabled, href: '/dashboard/licensing' },
        ]}
      />

      <KpiGrid>
        <KpiCard
          label="Contest entries"
          icon={Send}
          loading={entriesLoading}
          value={kpi.entries}
          delta={kpi.entriesDelta}
          hint={kpi.pending ? `${kpi.pending} still in review` : 'None waiting on review'}
          href="/dashboard/artworks"
        />
        <KpiCard
          label="Acceptance rate"
          icon={CheckCircle2}
          loading={entriesLoading}
          value={kpi.acceptance == null ? '—' : `${kpi.acceptance}%`}
          hint={kpi.wins ? `${kpi.wins} win${kpi.wins === 1 ? '' : 's'} in this period` : 'Of entries decided this period'}
        />
        <KpiCard
          label="Earnings"
          icon={Wallet}
          loading={payoutsLoading || licensesLoading}
          value={formatMoney(kpi.earned)}
          delta={kpi.earnedDelta}
          hint={`${kpi.licences} licence${kpi.licences === 1 ? '' : 's'} sold`}
          href="/dashboard/licensing"
        />
        <KpiCard
          label="Artwork views"
          icon={Eye}
          loading={artworksLoading}
          value={compactNumber(kpi.views)}
          hint={`${compactNumber(kpi.favorites)} favourites · all time`}
          href="/dashboard/analytics"
        />
      </KpiGrid>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TrendChartCard
            title="Activity"
            description={rangeLabel(range)}
            loading={loading || payoutsLoading}
            data={series}
            kind="bar"
            metrics={[
              { key: 'entries', label: 'Entries', total: kpi.entries },
              { key: 'earnings', label: 'Earnings', format: dollars, total: formatMoney(kpi.earned) },
            ]}
            empty={
              <>
                <span>No activity in this period.</span>
                <Link href="/explore/contests" className="font-medium text-accent-foreground underline-offset-4 hover:underline">
                  Find a contest to enter
                </Link>
              </>
            }
          />
        </div>
        <AttentionCard items={attention} loading={loading} emptyText="No agreements to sign, drafts to publish or deadlines this week." />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 space-y-0 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="text-base">Your contest entries</CardTitle>
            <CardDescription>Track every entry from review to licence.</CardDescription>
          </div>
          <div className="relative md:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search artwork or contest"
              aria-label="Search entries"
              className="h-9 pl-8"
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <FilterChips
            label="Filter entries by status"
            value={filter}
            onChange={(v) => {
              setFilter(v);
              setShowAll(false);
            }}
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'pending', label: 'In review', count: counts.pending },
              { value: 'approved', label: 'Approved', count: counts.approved },
              { value: 'winner', label: 'Winners', count: counts.winner },
              { value: 'rejected', label: 'Not accepted', count: counts.rejected },
            ]}
          />

          {entriesLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : entries.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-subtle text-accent-foreground">
                <Inbox className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="font-medium">No entries yet</p>
                <p className="text-sm text-muted-foreground">Enter a contest to get your work in front of brands.</p>
              </div>
              <Button asChild>
                <Link href="/explore/contests">Browse open contests</Link>
              </Button>
            </div>
          ) : visibleEntries.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No entries match this filter.</p>
          ) : (
            <>
              <ul className="divide-y rounded-lg border">
                {(showAll ? visibleEntries : visibleEntries.slice(0, 8)).map((e) => {
                  const badge = ENTRY_BADGE[e.entry_status] ?? ENTRY_BADGE.pending;
                  return (
                    <li key={e.entry_id}>
                      <Link
                        href={`/dashboard/submissions/${e.artwork_id}`}
                        className="flex items-center gap-3 p-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-muted">
                          <Image
                            src={e.thumbnail_url || e.artwork_file_url || '/placeholder.svg'}
                            alt=""
                            fill
                            sizes="48px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{e.artwork_title || 'Untitled'}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {e.contest_title} · {new Date(e.submitted_at).toLocaleDateString()}
                          </p>
                        </div>
                        {e.entry_rank != null && e.entry_status === 'winner' && (
                          <span className="hidden items-center gap-1 text-xs font-medium sm:flex">
                            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />#{e.entry_rank}
                          </span>
                        )}
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {visibleEntries.length > 8 && (
                <div className="text-center">
                  <Button variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)}>
                    {showAll ? 'Show less' : `Show all ${visibleEntries.length}`}
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Top artworks</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/analytics">All stats</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {artworksLoading ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              <RankedBars rows={topArtworks} format={(n) => `${compactNumber(n)} views`} emptyText="Upload artwork to start tracking views." />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Open calls for you</CardTitle>
              <CardDescription>Live contests you haven&apos;t entered yet.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/opportunities">See all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {openCalls.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                You&apos;ve entered every live contest. New ones appear here when they open.
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-3">
                {openCalls.map((c) => {
                  const left = daysUntil(c.submission_end_date);
                  return (
                    <li key={c.id} className="flex flex-col overflow-hidden rounded-lg border">
                      <div className="relative aspect-[16/9] bg-muted">
                        {c.hero_image && (
                          // Brand-uploaded hero images can come from any host, which
                          // next/image rejects unless whitelisted; explore cards use <img> too.
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.hero_image} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
                        )}
                        <Badge variant={left != null && left <= 3 ? 'warning' : 'secondary'} className="absolute left-2 top-2">
                          {deadlineLabel(c.submission_end_date)}
                        </Badge>
                      </div>
                      <div className="flex flex-1 flex-col gap-2 p-3">
                        <div className="min-w-0">
                          <p className="line-clamp-1 text-sm font-medium">{c.title}</p>
                          {c.brand_name && <p className="text-xs text-muted-foreground">{c.brand_name}</p>}
                        </div>
                        <div className="mt-auto flex gap-2">
                          <Button size="sm" className="flex-1" asChild>
                            <Link href={`/submissions/new?contest=${c.slug}`}>Enter</Link>
                          </Button>
                          <Button size="sm" variant="outline" asChild>
                            <Link href={`/contest/${c.slug}`} aria-label={`Read the brief for ${c.title}`}>
                              Brief
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <QuickAction href="/dashboard/artworks" icon={Sparkles} label="My artworks" description="Edit, publish and track" />
        <QuickAction href="/dashboard/licensing" icon={Award} label="Licensing & earnings" description="Licences you've issued" />
        <QuickAction href="/dashboard/store" icon={Heart} label="Merch store" description="Sell your art on products" />
        <QuickAction href={artistHref(user?.username)} icon={Eye} label="Public portfolio" description="See what brands see" />
      </div>
    </DashboardPage>
  );
}
