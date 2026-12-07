'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, Check, X } from 'lucide-react';
import { useAuth } from '@/store/AuthContext';
import {
  useGetContestsQuery,
  useGetContestEntriesQuery,
  useUpdateEntryStatusMutation,
} from '@/services/api/contestsApi';
import { toast } from '@/components/ui/use-toast';
import { contestsWithBrandSlug, entryDetailPath } from '@/lib/submissions/entry-detail-link';
import {
  buildEntriesQueryArgs,
  foldEntriesPage,
  PAGE_SIZE,
  type ExtendedContestEntry,
} from '@/components/opportunities/submission-pagination';

function ContestPendingEntries({
  contestId,
  contestTitle,
  brandSlug,
  onCount,
}: {
  contestId: string;
  contestTitle: string;
  brandSlug: string;
  /** Reports this contest's pending total so the parent can show "all caught up". */
  onCount?: (contestId: string, pending: number) => void;
}) {
  // Paged in from the server and accumulated client-side, same as the brand
  // Monitor list. Without this the card took the endpoint's default page of 20
  // and had no way to reach the rest of a contest's pending entries.
  const [offset, setOffset] = useState(0);
  const [entries, setEntries] = useState<ExtendedContestEntry[]>([]);
  // Held in state so the count stays stable while the next page is fetching
  // (the query's `data` briefly goes undefined when `offset` changes).
  const [totalEntries, setTotalEntries] = useState(0);

  const entriesQueryArgs = useMemo(
    () => buildEntriesQueryArgs({ contestId, offset, statusFilter: 'pending', search: '' }),
    [contestId, offset]
  );

  const { data, isLoading, isFetching } = useGetContestEntriesQuery(entriesQueryArgs);
  const [updateEntryStatus, { isLoading: isUpdating }] = useUpdateEntryStatusMutation();

  useEffect(() => {
    if (typeof data?.total === 'number') setTotalEntries(data.total);
  }, [data]);

  useEffect(() => {
    if (!isLoading) onCount?.(contestId, totalEntries);
  }, [contestId, totalEntries, isLoading, onCount]);

  // Fold each fetched page into the accumulated list. Dedupe by id so a
  // StrictMode double-invoke or a post-mutation refetch cannot double-append,
  // and let page 0 replace the list (refreshed data after approve/reject).
  useEffect(() => {
    const page = data?.entries;
    if (!page) return;
    setEntries((prev) => foldEntriesPage(prev, page, offset));
  }, [data, offset]);

  const canLoadMore = entries.length < totalEntries;
  const loadMore = useCallback(() => {
    setOffset((prev) => prev + PAGE_SIZE);
  }, []);

  const handleDecision = async (entryId: string, status: 'approved' | 'rejected') => {
    try {
      await updateEntryStatus({ contestId, entryId, status }).unwrap();
      // Drop it locally as well as invalidating: the entry is no longer
      // pending, and on a later page the refetch only replaces that page, so
      // without this a decided entry would linger in the accumulated list.
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      setTotalEntries((prev) => Math.max(0, prev - 1));
      toast({ title: status === 'approved' ? 'Entry approved' : 'Entry rejected' });
    } catch (err: any) {
      toast({
        title: 'Action failed',
        description: err?.data?.error || 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  // Only spin on the very first page. Changing `offset` gives RTK Query a new
  // cache key, so isLoading goes true again on every "Load more" - gating the
  // whole grid on it would blank the loaded entries mid-scroll.
  if (isLoading && entries.length === 0) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (entries.length === 0) return null;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium text-muted-foreground">{contestTitle}</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {entries.map((entry) => (
          <Card key={entry.id} className="overflow-hidden">
            {/* The link covers the thumbnail and title only. Wrapping the whole
                card would nest the Approve/Reject buttons inside an anchor, so
                deciding on an entry would navigate away instead. */}
            <Link
              href={entryDetailPath(brandSlug, contestId, entry.id)}
              className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`View full details for ${entry.artwork.title}`}
            >
              <div className="aspect-square relative bg-muted">
                <Image
                  src={entry.artwork.thumbnail_url || entry.artwork.file_url || '/placeholder.svg'}
                  alt={entry.artwork.title}
                  fill
                  className="object-cover transition-transform hover:scale-105"
                />
              </div>
            </Link>
            <CardContent className="p-4 space-y-3">
              <div>
                <Link
                  href={entryDetailPath(brandSlug, contestId, entry.id)}
                  className="font-medium line-clamp-1 hover:underline"
                >
                  {entry.artwork.title}
                </Link>
                <p className="text-xs text-muted-foreground">By {entry.creator.username}</p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  className="flex-1 bg-success-strong hover:bg-success/90"
                  disabled={isUpdating}
                  onClick={() => handleDecision(entry.id, 'approved')}
                >
                  <Check className="mr-1 h-4 w-4" />
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  disabled={isUpdating}
                  onClick={() => handleDecision(entry.id, 'rejected')}
                >
                  <X className="mr-1 h-4 w-4" />
                  Reject
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      {canLoadMore && (
        <div className="flex flex-col items-center gap-2 pt-1">
          <p className="text-xs text-muted-foreground">
            Showing {entries.length} of {totalEntries}
          </p>
          <Button variant="outline" size="sm" disabled={isFetching} onClick={loadMore}>
            {isFetching ? 'Loading...' : 'Load more'}
          </Button>
        </div>
      )}
    </div>
  );
}

export function PendingEntriesReview({
  brandId,
  title = 'Pending submissions to review',
}: {
  /** Limit to one brand (the dashboard's active brand). Defaults to all of the user's brands. */
  brandId?: string | undefined;
  title?: string | undefined;
} = {}) {
  const { user } = useAuth();
  const brands = user?.brands || [];
  const brandIds = brands.map((b) => b.id);

  // Was useGetContestsQuery(undefined): the *public* catalogue (latest 20
  // public, non-draft contests across every brand) filtered client-side. A
  // brand's private contests, and anything older than the platform's 20
  // newest, never showed up here, so their entries could not be reviewed.
  // Passing brandId makes the API return this brand's own contests.
  const targetBrandId = brandId ?? brandIds[0];
  const { data: contestsData, isLoading: contestsLoading } = useGetContestsQuery(
    { brandId: targetBrandId, limit: 100 },
    { skip: !targetBrandId }
  );

  // Only contests this manager owns, each paired with the brand slug its detail
  // link should sit under. Drafts cannot have entries.
  // (Filtered before pairing: contestsWithBrandSlug returns a narrower contest
  // type without `status`.)
  const myContests = contestsWithBrandSlug(
    (contestsData?.contests ?? []).filter((c) => c.status !== 'draft' && c.status !== 'archived'),
    brands
  );

  const [counts, setCounts] = useState<Record<string, number>>({});
  const reportCount = useCallback((id: string, n: number) => {
    setCounts((prev) => (prev[id] === n ? prev : { ...prev, [id]: n }));
  }, []);
  const reported = myContests.filter(({ contest }) => contest.id in counts);
  const totalPending = reported.reduce((sum, { contest }) => sum + (counts[contest.id] ?? 0), 0);
  const allReported = myContests.length > 0 && reported.length === myContests.length;

  if (!user || brandIds.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {title}
          {totalPending > 0 && (
            <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
              {totalPending}
            </span>
          )}
        </CardTitle>
        <CardDescription>Approve or reject entries without leaving the dashboard.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {contestsLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : myContests.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No published opportunities yet. Entries will appear here once artists start submitting.
          </p>
        ) : (
          <>
            {myContests.map(({ contest, brandSlug }) => (
              <ContestPendingEntries
                key={contest.id}
                contestId={contest.id}
                contestTitle={contest.title}
                brandSlug={brandSlug}
                onCount={reportCount}
              />
            ))}
            {allReported && totalPending === 0 && (
              <div className="flex flex-col items-center gap-2 py-6 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-success-subtle text-success-strong">
                  <Check className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="font-medium">You&apos;re all caught up</p>
                <p className="text-sm text-muted-foreground">No entries are waiting for review.</p>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}