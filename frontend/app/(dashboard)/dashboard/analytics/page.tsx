'use client';

// Artist analytics. This page used to render hard-coded sample numbers
// ("4,821 views", "+16% from last month") as if they were the artist's own.
// It now shows only what the API actually records: per-artwork views and
// favourites, and contest entries over time.

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, ArrowUp, Eye, Heart, ImageIcon, Send } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DashboardPage,
  KpiCard,
  KpiGrid,
  PageHeader,
  RangePicker,
  TrendChartCard,
  useDashboardRange,
} from '@/components/dashboard/kit';
import { useGetMyArtworksQuery, type ArtworkListItem } from '@/services/api/artworkApi';
import { useGetMyContestEntriesQuery } from '@/services/api/contestsApi';
import { bucketSeries, compactNumber, inRange, rangeLabel } from '@/lib/dashboard/metrics';
import { cn } from '@/lib/utils';

type SortKey = 'views_count' | 'favorites_count' | 'created_at' | 'title';

export default function AnalyticsPage() {
  const [range, setRange] = useDashboardRange('artist-analytics');
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'views_count', dir: 'desc' });

  const { data: artworksData, isLoading: artworksLoading } = useGetMyArtworksQuery({ limit: 50 });
  const { data: entriesData, isLoading: entriesLoading } = useGetMyContestEntriesQuery({ limit: 200 });

  const artworks = useMemo(() => artworksData?.artworks ?? [], [artworksData]);
  const entries = useMemo(() => entriesData?.entries ?? [], [entriesData]);

  const totals = useMemo(() => {
    const views = artworks.reduce((s, a) => s + (a.views_count ?? 0), 0);
    const favs = artworks.reduce((s, a) => s + (a.favorites_count ?? 0), 0);
    const published = artworks.filter((a) => a.status === 'published').length;
    return {
      views,
      favs,
      published,
      perArtwork: artworks.length ? Math.round(views / artworks.length) : 0,
      favRate: views ? Math.round((favs / views) * 1000) / 10 : null,
    };
  }, [artworks]);

  const series = useMemo(
    () =>
      bucketSeries(
        [
          ...entries.map((e) => ({ d: e.submitted_at, entries: 1, uploads: 0 })),
          ...artworks.map((a) => ({ d: a.created_at, entries: 0, uploads: 1 })),
        ],
        (r) => r.d,
        { entries: (r) => r.entries, uploads: (r) => r.uploads },
        range
      ),
    [entries, artworks, range]
  );

  const sorted = useMemo(() => {
    const val = (a: ArtworkListItem) =>
      sort.key === 'title' ? (a.title || '').toLowerCase() : sort.key === 'created_at' ? a.created_at : (a[sort.key] ?? 0);
    return [...artworks].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      const c = x < y ? -1 : x > y ? 1 : 0;
      return sort.dir === 'asc' ? c : -c;
    });
  }, [artworks, sort]);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'title' ? 'asc' : 'desc' }));

  const Th = ({ k, children, right }: { k: SortKey; children: React.ReactNode; right?: boolean }) => {
    const active = sort.key === k;
    return (
      <th className={cn('px-3 py-2 font-medium', right && 'text-right')} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button type="button" onClick={() => toggleSort(k)} className={cn('inline-flex items-center gap-1 hover:text-foreground', active && 'text-foreground')}>
          {children}
          {active && (sort.dir === 'asc' ? <ArrowUp className="h-3 w-3" aria-hidden="true" /> : <ArrowDown className="h-3 w-3" aria-hidden="true" />)}
        </button>
      </th>
    );
  };

  const entriesInRange = entries.filter((e) => inRange(e.submitted_at, range)).length;
  const uploadsInRange = artworks.filter((a) => inRange(a.created_at, range)).length;

  return (
    <DashboardPage>
      <PageHeader
        title="Analytics"
        description="How your artwork is performing. Views and favourites are all-time totals."
        actions={<RangePicker value={range} onChange={setRange} />}
      />

      <KpiGrid>
        <KpiCard label="Total views" icon={Eye} loading={artworksLoading} value={compactNumber(totals.views)} hint={`${compactNumber(totals.perArtwork)} per artwork on average`} />
        <KpiCard
          label="Favourites"
          icon={Heart}
          loading={artworksLoading}
          value={compactNumber(totals.favs)}
          hint={totals.favRate == null ? 'No views yet' : `${totals.favRate}% of views`}
        />
        <KpiCard label="Published artworks" icon={ImageIcon} loading={artworksLoading} value={totals.published} hint={`${artworks.length} in total`} href="/dashboard/artworks" />
        <KpiCard label="Contest entries" icon={Send} loading={entriesLoading} value={entriesInRange} hint={rangeLabel(range)} />
      </KpiGrid>

      <TrendChartCard
        title="Output over time"
        description={rangeLabel(range)}
        loading={artworksLoading || entriesLoading}
        data={series}
        kind="bar"
        metrics={[
          { key: 'entries', label: 'Contest entries', total: entriesInRange },
          { key: 'uploads', label: 'Uploads', total: uploadsInRange },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Artwork performance</CardTitle>
          <CardDescription>Click a column to sort. Click a row to manage the artwork.</CardDescription>
        </CardHeader>
        <CardContent>
          {artworksLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : artworks.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No artworks yet.{' '}
              <Link href="/dashboard/artworks/new" className="font-medium text-accent-foreground underline-offset-4 hover:underline">
                Upload your first one
              </Link>
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                  <tr>
                    <Th k="title">Artwork</Th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <Th k="views_count" right>
                      Views
                    </Th>
                    <Th k="favorites_count" right>
                      Favourites
                    </Th>
                    <Th k="created_at" right>
                      Added
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((a) => (
                    <tr key={a.id} className="border-t hover:bg-muted/40">
                      <td className="px-3 py-2">
                        <Link href={`/dashboard/submissions/${a.id}`} className="flex items-center gap-3 font-medium hover:underline">
                          <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded bg-muted">
                            <Image src={a.thumbnail_url || a.file_url || '/placeholder.svg'} alt="" fill sizes="36px" className="object-cover" />
                          </span>
                          <span className="line-clamp-1">{a.title || 'Untitled'}</span>
                        </Link>
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={a.status === 'published' ? 'success' : a.status === 'rejected' ? 'destructive' : 'secondary'} className="capitalize">
                          {a.status.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{(a.views_count ?? 0).toLocaleString()}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{(a.favorites_count ?? 0).toLocaleString()}</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">{new Date(a.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </DashboardPage>
  );
}
