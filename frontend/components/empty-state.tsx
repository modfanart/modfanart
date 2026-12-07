import { Inbox, PlusCircle } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';

import type React from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  // `| undefined` so callers can pass a conditional value (the project builds
  // with exactOptionalPropertyTypes).
  actionLabel?: string | undefined;
  actionLink?: string | undefined;
  icon?: React.ReactNode | undefined;
  /** @deprecated no longer renders anything; kept so old call sites compile. */
  showImage?: boolean | undefined;
}

// The action is opt-in: pass actionLink to get a button. It used to default to
// "Create New" -> /submissions/new, so every empty state that did not ask for a
// button got one anyway, pointing at the artist artwork-submission form. On the
// contest manage page that put a "Create New" button under "No judges assigned
// yet", which 404s on any build without that route.
export function EmptyState({
  title,
  description,
  actionLabel = 'Create New',
  actionLink,
  icon,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      {/* The picture used to be a grey placeholder.svg, which read as a broken
          image. Now a brand-tinted icon (Inbox unless one is passed). */}
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-primary-subtle text-accent-foreground [&_svg]:h-7 [&_svg]:w-7">
        {icon ?? <Inbox aria-hidden="true" />}
      </div>

      <h3 className="text-xl font-semibold mb-2">{title}</h3>
      <p className="text-muted-foreground max-w-md mb-6">{description}</p>

      {actionLink && (
        <Button asChild className="bg-primary hover:bg-primary-hover">
          <Link href={actionLink}>
            <PlusCircle className="mr-2 h-4 w-4" aria-hidden="true" />
            {actionLabel}
          </Link>
        </Button>
      )}
    </div>
  );
}
