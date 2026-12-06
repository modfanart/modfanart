'use client';

// /dashboard/submissions for brand accounts: every entry waiting for a
// decision across the active brand's opportunities, with a shortcut to each
// opportunity's full monitor (search, filters, judging, licensing).

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { DashboardPage, PageHeader } from '@/components/dashboard/kit';
import { PendingEntriesReview } from '@/components/submissions/pending-entries-review';
import { useActiveBrand } from '@/hooks/use-active-brand';
import { useGetContestsQuery } from '@/services/api/contestsApi';
import { deadlineLabel } from '@/lib/dashboard/metrics';

export function BrandSubmissionsInbox() {
  const { brand } = useActiveBrand();
  const brandId = brand?.id ?? '';
  const { data, isLoading } = useGetContestsQuery({ brandId, limit: 100 }, { skip: !brandId });
  const contests = (data?.contests ?? []).filter((c) => c.brand_id === brandId && c.status !== 'draft');

  return (
    <DashboardPage>
      <PageHeader
        title="Submissions"
        description={brand ? `Entries to ${brand.name}'s opportunities.` : 'Entries to your opportunities.'}
      />

      <PendingEntriesReview brandId={brandId || undefined} title="Waiting for your decision" />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">All entries by opportunity</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : contests.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No published opportunities yet.{' '}
              <Link href="/dashboard/opportunities/new" className="font-medium text-accent-foreground underline-offset-4 hover:underline">
                Create one
              </Link>
            </p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {contests.map((c) => (
                <li key={c.id} className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.entry_count ?? 0} entries · <span className="capitalize">{c.status}</span>
                      {c.status === 'live' && ` · ${deadlineLabel(c.submission_end_date)}`}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/dashboard/opportunities/${c.id}/monitor`}>
                      Open <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </DashboardPage>
  );
}
