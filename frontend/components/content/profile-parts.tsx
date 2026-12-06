'use client';

// Building blocks shared by the public profile pages (/brand/<slug> and
// /artist/<username>) so both read as one product.

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export function Stat({ icon: Icon, value, label }: { icon: React.ElementType; value: string; label: string }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <Icon className="h-4 w-4 text-inverse-muted" aria-hidden="true" />
      <span className="font-semibold">{value}</span>
      <span className="text-inverse-muted">{label}</span>
    </li>
  );
}

export function Section({
  id,
  title,
  subtitle,
  action,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string | undefined;
  action?: { href: string; label: string } | undefined;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-[calc(var(--nav-h)+4rem)]">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id={`${id}-h`} className="text-xl font-bold md:text-2xl">{title}</h2>
          {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {action && (
          <Link href={action.href} className="inline-flex items-center gap-1 text-sm font-medium text-accent-foreground hover:underline">
            {action.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed bg-muted/30 p-6 text-center text-muted-foreground">{children}</p>;
}
