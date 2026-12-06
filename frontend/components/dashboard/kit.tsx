'use client';

// Shared building blocks for the artist, seller and brand dashboards, so the
// three read as one product: same header, KPI tiles, range picker, chart
// card, "needs attention" list and setup checklist.

import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Check, ChevronRight, X } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { cn } from '@/lib/utils';
import { RANGE_OPTIONS, isRangeKey, type RangeKey, type SeriesPoint } from '@/lib/dashboard/metrics';

/* ─────────────────────────── Layout ─────────────────────────── */

export function DashboardPage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-7xl space-y-6 p-4 md:p-6 lg:p-8', className)}>{children}</div>;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  media,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  media?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        {media}
        <div className="min-w-0">
          {eyebrow && <p className="text-sm font-medium text-muted-foreground">{eyebrow}</p>}
          <h1 className="truncate text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {action}
    </div>
  );
}

/* ─────────────────────────── Range ─────────────────────────── */

/**
 * Time range shared by a dashboard's KPIs and chart. Remembered per
 * dashboard in localStorage (wrapped: storage can throw or be empty).
 * Not in the URL on purpose: useSearchParams on /dashboard would need a
 * Suspense boundary around the whole role switch.
 */
export function useDashboardRange(storageKey: string, initial: RangeKey = '30d') {
  const [range, setRangeState] = useState<RangeKey>(initial);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`mod.range.${storageKey}`);
      if (isRangeKey(saved)) setRangeState(saved);
    } catch {
      /* storage unavailable */
    }
  }, [storageKey]);

  const setRange = useCallback(
    (r: RangeKey) => {
      setRangeState(r);
      try {
        window.localStorage.setItem(`mod.range.${storageKey}`, r);
      } catch {
        /* storage unavailable */
      }
    },
    [storageKey]
  );

  return [range, setRange] as const;
}

export function RangePicker({ value, onChange }: { value: RangeKey; onChange: (r: RangeKey) => void }) {
  return (
    <div role="radiogroup" aria-label="Time range" className="inline-flex rounded-lg border bg-muted/40 p-0.5">
      {RANGE_OPTIONS.map((o) => {
        const active = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.long}
            onClick={() => onChange(o.key)}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ─────────────────────────── KPI ─────────────────────────── */

export function DeltaBadge({ value, suffix = 'vs prev.' }: { value: number | null; suffix?: string }) {
  if (value == null) return null;
  const up = value > 0;
  const flat = value === 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium',
        flat
          ? 'bg-muted text-muted-foreground'
          : up
            ? 'bg-success-subtle text-success-strong'
            : 'bg-destructive-subtle text-destructive-strong'
      )}
    >
      {!flat && <Icon className="h-3 w-3" aria-hidden="true" />}
      {up ? '+' : ''}
      {value}%<span className="sr-only"> {suffix}</span>
    </span>
  );
}

export function KpiCard({
  label,
  value,
  icon: Icon,
  hint,
  delta,
  href,
  loading,
  emphasis,
}: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  hint?: ReactNode;
  delta?: number | null;
  href?: string;
  loading?: boolean;
  /** Draws the eye to a number that needs action (e.g. items to review). */
  emphasis?: boolean;
}) {
  const body = (
    <Card
      className={cn(
        'h-full transition-colors',
        href && 'group-hover:border-primary/40 group-focus-visible:ring-2 group-focus-visible:ring-ring',
        emphasis && 'border-primary/40 bg-primary-subtle/40'
      )}
    >
      <CardContent className="flex h-full flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-muted-foreground">{label}</span>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-subtle text-accent-foreground">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums tracking-tight">{value}</span>
            <DeltaBadge value={delta ?? null} />
          </div>
        )}
        {hint && (
          <p className="mt-auto flex items-center gap-1 text-xs text-muted-foreground">
            {hint}
            {href && <ChevronRight className="ml-auto h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />}
          </p>
        )}
      </CardContent>
    </Card>
  );

  if (!href) return body;
  return (
    <Link href={href} className="group block rounded-lg focus-visible:outline-none" aria-label={`${label}: open details`}>
      {body}
    </Link>
  );
}

export function KpiGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

/* ─────────────────────────── Charts ─────────────────────────── */

export interface ChartMetric {
  key: string;
  label: string;
  /** Formats values on the tooltip and axis. */
  format?: (n: number) => string;
  /** Sum of the visible range, shown on the metric tab. */
  total?: ReactNode;
}

/**
 * One chart card, several metrics: the metric tabs switch which series is
 * drawn (one series at a time — never two y-scales on one chart). Hover
 * shows a tooltip; the table toggle gives a non-visual reading.
 */
export function TrendChartCard({
  title,
  description,
  data,
  metrics,
  loading,
  kind = 'area',
  empty,
  actions,
}: {
  title: string;
  description?: ReactNode;
  data: SeriesPoint[];
  metrics: ChartMetric[];
  loading?: boolean;
  kind?: 'area' | 'bar';
  empty?: ReactNode;
  actions?: ReactNode;
}) {
  const [active, setActive] = useState(metrics[0]?.key);
  const [asTable, setAsTable] = useState(false);
  const metric = metrics.find((m) => m.key === active) ?? metrics[0];
  const gradientId = useId().replace(/:/g, '');
  const fmt = metric?.format ?? ((n: number) => n.toLocaleString());
  const hasData = data.some((p) => Number(p[metric?.key ?? '']) > 0);

  // The shadcn tooltip replaces the whole row when given a formatter, so
  // draw the swatch + metric name + formatted value ourselves.
  const tooltipRow = (v: unknown) => (
    <div className="flex w-full items-center gap-2">
      <span className="h-2.5 w-2.5 shrink-0 rounded-[2px] bg-[hsl(var(--chart-1))]" aria-hidden="true" />
      <span className="text-muted-foreground">{metric?.label}</span>
      <span className="ml-auto font-mono font-medium tabular-nums text-foreground">{fmt(Number(v))}</span>
    </div>
  );

  const config: ChartConfig = metric ? { [metric.key]: { label: metric.label, color: 'hsl(var(--chart-1))' } } : {};

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-col gap-3 space-y-0 pb-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <div className="flex items-center gap-2">
          {actions}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => setAsTable((v) => !v)}
            aria-pressed={asTable}
          >
            {asTable ? 'Chart' : 'Table'}
          </Button>
        </div>
      </CardHeader>

      {metrics.length > 1 && (
        <div role="tablist" aria-label={`${title} metric`} className="flex gap-1 overflow-x-auto px-6">
          {metrics.map((m) => {
            const on = m.key === metric?.key;
            return (
              <button
                key={m.key}
                role="tab"
                aria-selected={on}
                type="button"
                onClick={() => setActive(m.key)}
                className={cn(
                  'flex min-w-[7rem] flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  on ? 'border-primary/50 bg-primary-subtle/50' : 'border-transparent hover:bg-muted'
                )}
              >
                <span className="text-xs text-muted-foreground">{m.label}</span>
                {m.total != null && <span className="text-base font-semibold tabular-nums">{m.total}</span>}
              </button>
            );
          })}
        </div>
      )}

      <CardContent className="flex-1 pt-4">
        {loading ? (
          <Skeleton className="h-[240px] w-full" />
        ) : !hasData ? (
          <div className="flex h-[240px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-center text-sm text-muted-foreground">
            {empty ?? 'Nothing in this period yet.'}
          </div>
        ) : asTable ? (
          <div className="max-h-[240px] overflow-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Period</th>
                  <th className="px-3 py-2 text-right font-medium">{metric?.label}</th>
                </tr>
              </thead>
              <tbody>
                {data
                  .filter((p) => Number(p[metric!.key]) > 0)
                  .map((p) => (
                    <tr key={p.key} className="border-t">
                      <td className="px-3 py-1.5">{p.label}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{fmt(Number(p[metric!.key]))}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ChartContainer config={config} className="h-[240px] w-full">
            {kind === 'bar' ? (
              <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} width={48} fontSize={12} tickFormatter={(v) => fmt(Number(v))} allowDecimals={false} />
                <ChartTooltip
                  cursor={{ fill: 'hsl(var(--muted))' }}
                  content={<ChartTooltipContent formatter={tooltipRow} />}
                />
                <Bar dataKey={metric!.key} fill={`var(--color-${metric!.key})`} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            ) : (
              <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={`var(--color-${metric!.key})`} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={`var(--color-${metric!.key})`} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} width={48} fontSize={12} tickFormatter={(v) => fmt(Number(v))} allowDecimals={false} />
                <ChartTooltip
                  cursor={{ stroke: 'hsl(var(--border))' }}
                  content={<ChartTooltipContent formatter={tooltipRow} />}
                />
                <Area
                  type="monotone"
                  dataKey={metric!.key}
                  stroke={`var(--color-${metric!.key})`}
                  strokeWidth={2}
                  fill={`url(#${gradientId})`}
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            )}
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

/** Horizontal ranked bars (top artworks, top products …). Labels are text, not colour. */
export function RankedBars({
  rows,
  format = (n) => n.toLocaleString(),
  emptyText = 'Nothing to rank yet.',
}: {
  rows: { id: string; label: ReactNode; value: number; href?: string; sub?: ReactNode }[];
  format?: (n: number) => string;
  emptyText?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const inner = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-medium">{r.label}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{format(r.value)}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
            </div>
            {r.sub && <p className="mt-1 text-xs text-muted-foreground">{r.sub}</p>}
          </>
        );
        return (
          <li key={r.id}>
            {r.href ? (
              <Link href={r.href} className="block rounded-md p-1 -m-1 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {inner}
              </Link>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ─────────────────────────── Attention list ─────────────────────────── */

export type AttentionTone = 'action' | 'warning' | 'info' | 'success';

export interface AttentionItem {
  id: string;
  icon: LucideIcon;
  tone: AttentionTone;
  title: ReactNode;
  description?: ReactNode;
  href?: string;
  cta?: string;
  onClick?: () => void;
}

const TONE: Record<AttentionTone, string> = {
  action: 'bg-primary-subtle text-accent-foreground',
  warning: 'bg-warning-subtle text-warning-strong',
  info: 'bg-info-subtle text-info',
  success: 'bg-success-subtle text-success-strong',
};

export function AttentionCard({
  title = 'Needs your attention',
  items,
  loading,
  emptyTitle = "You're all caught up",
  emptyText = 'Nothing needs your attention right now.',
}: {
  title?: string;
  items: AttentionItem[];
  loading?: boolean;
  emptyTitle?: string;
  emptyText?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          {title}
          {!loading && items.length > 0 && (
            <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
              {items.length}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : items.length === 0 ? (
          <div className="flex items-center gap-3 rounded-lg bg-muted/50 p-4">
            <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', TONE.success)}>
              <Check className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium">{emptyTitle}</p>
              <p className="text-xs text-muted-foreground">{emptyText}</p>
            </div>
          </div>
        ) : (
          <ul className="divide-y">
            {items.map((item) => {
              const Icon = item.icon;
              const row = (
                <div className="flex items-center gap-3 py-3">
                  <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', TONE[item.tone])}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{item.title}</p>
                    {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}
                  </div>
                  {(item.href || item.onClick) && (
                    <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-accent-foreground">
                      {item.cta ?? 'Open'}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                </div>
              );
              return (
                <li key={item.id}>
                  {item.href ? (
                    <Link href={item.href} className="block rounded-md px-2 -mx-2 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {row}
                    </Link>
                  ) : item.onClick ? (
                    <button type="button" onClick={item.onClick} className="block w-full rounded-md px-2 -mx-2 text-left hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {row}
                    </button>
                  ) : (
                    row
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/* ─────────────────────────── Setup checklist ─────────────────────────── */

export interface ChecklistStep {
  id: string;
  label: string;
  description?: string;
  done: boolean;
  href: string;
}

/**
 * Getting-started steps. Hidden once every step is done, or when the user
 * dismisses it (remembered per browser).
 */
export function SetupChecklist({
  storageKey,
  title,
  steps,
}: {
  storageKey: string;
  title: string;
  steps: ChecklistStep[];
}) {
  const [dismissed, setDismissed] = useState(true); // avoid a flash before storage is read
  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(`mod.checklist.${storageKey}`) === '1');
    } catch {
      setDismissed(false);
    }
  }, [storageKey]);

  const doneCount = steps.filter((s) => s.done).length;
  if (dismissed || steps.length === 0 || doneCount === steps.length) return null;
  const pct = Math.round((doneCount / steps.length) * 100);

  return (
    <Card className="border-primary/30">
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0 pb-3">
        <div className="space-y-1">
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>
            {doneCount} of {steps.length} done
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label="Hide checklist"
          onClick={() => {
            setDismissed(true);
            try {
              window.localStorage.setItem(`mod.checklist.${storageKey}`, '1');
            } catch {
              /* storage unavailable */
            }
          }}
        >
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">
        <div
          className="h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Setup progress"
        >
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s) => (
            <li key={s.id}>
              <Link
                href={s.href}
                className={cn(
                  'flex h-full items-start gap-3 rounded-lg border p-3 text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  s.done && 'bg-muted/40'
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                    s.done ? 'border-transparent bg-success-strong text-white' : 'border-muted-foreground/40'
                  )}
                  aria-hidden="true"
                >
                  {s.done && <Check className="h-3 w-3" />}
                </span>
                <span>
                  <span className={cn('block font-medium', s.done && 'text-muted-foreground line-through')}>
                    {s.label}
                  </span>
                  {s.description && !s.done && <span className="block text-xs text-muted-foreground">{s.description}</span>}
                  <span className="sr-only">{s.done ? ' (done)' : ' (to do)'}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

/* ─────────────────────────── Filters ─────────────────────────── */

export function FilterChips<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              on ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:text-foreground'
            )}
          >
            {o.label}
            {o.count != null && (
              <span className={cn('tabular-nums', on ? 'opacity-80' : 'text-muted-foreground')}>{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function QuickAction({
  href,
  icon: Icon,
  label,
  description,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-lg border p-3 transition-colors hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-accent-foreground">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block truncate text-xs text-muted-foreground">{description}</span>
      </span>
      <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}
