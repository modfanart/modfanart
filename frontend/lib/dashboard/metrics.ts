// Pure helpers behind the artist / seller / brand dashboards: time ranges,
// period-over-period change, and bucketing dated rows into chart series.
// No React here so they can be unit-tested with node:test (tests/dashboard-metrics.test.js).

export type RangeKey = '7d' | '30d' | '90d' | '12m' | 'all';

export const RANGE_OPTIONS: { key: RangeKey; label: string; long: string }[] = [
  { key: '7d', label: '7D', long: 'Last 7 days' },
  { key: '30d', label: '30D', long: 'Last 30 days' },
  { key: '90d', label: '90D', long: 'Last 90 days' },
  { key: '12m', label: '12M', long: 'Last 12 months' },
  { key: 'all', label: 'All', long: 'All time' },
];

const DAY = 24 * 60 * 60 * 1000;

export function isRangeKey(v: unknown): v is RangeKey {
  return RANGE_OPTIONS.some((o) => o.key === v);
}

export function rangeLabel(key: RangeKey): string {
  return RANGE_OPTIONS.find((o) => o.key === key)?.long ?? '';
}

/** Start of the range (inclusive) or null for all time. */
export function rangeStart(key: RangeKey, now: Date = new Date()): Date | null {
  const t = startOfDay(now).getTime();
  switch (key) {
    case '7d':
      return new Date(t - 6 * DAY);
    case '30d':
      return new Date(t - 29 * DAY);
    case '90d':
      return new Date(t - 89 * DAY);
    case '12m': {
      const d = startOfDay(now);
      d.setDate(1);
      d.setMonth(d.getMonth() - 11);
      return d;
    }
    default:
      return null;
  }
}

/** The equally long window right before the range, for "vs previous period". */
export function previousRange(key: RangeKey, now: Date = new Date()): { start: Date; end: Date } | null {
  const start = rangeStart(key, now);
  if (!start) return null;
  if (key === '12m') {
    const prevStart = new Date(start);
    prevStart.setFullYear(prevStart.getFullYear() - 1);
    return { start: prevStart, end: start };
  }
  const len = startOfDay(now).getTime() + DAY - start.getTime();
  return { start: new Date(start.getTime() - len), end: start };
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function toDate(v: string | number | Date | null | undefined): Date | null {
  if (v == null || v === '') return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function inRange(
  value: string | number | Date | null | undefined,
  key: RangeKey,
  now: Date = new Date()
): boolean {
  const d = toDate(value);
  if (!d) return false;
  const start = rangeStart(key, now);
  return !start || d >= start;
}

export function inWindow(
  value: string | number | Date | null | undefined,
  window: { start: Date; end: Date } | null
): boolean {
  const d = toDate(value);
  if (!d || !window) return false;
  return d >= window.start && d < window.end;
}

/**
 * Percent change from `previous` to `current`, rounded. null when there is
 * nothing to compare against (previous period empty) so the UI can hide the
 * badge rather than show a misleading +100% / Infinity.
 */
export function percentChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

export interface SeriesPoint {
  /** Bucket start, ISO date (yyyy-mm-dd). */
  key: string;
  /** Short axis label: "Mar 4", "Mar". */
  label: string;
  [series: string]: number | string;
}

type Granularity = 'day' | 'week' | 'month';

function granularityFor(key: RangeKey, earliest: Date | null, now: Date): Granularity {
  if (key === '7d' || key === '30d') return 'day';
  if (key === '90d') return 'week';
  if (key === '12m') return 'month';
  // All time: pick by span so the chart never has hundreds of bars.
  if (!earliest) return 'month';
  const days = (now.getTime() - earliest.getTime()) / DAY;
  if (days <= 31) return 'day';
  if (days <= 180) return 'week';
  return 'month';
}

function bucketStart(d: Date, g: Granularity): Date {
  const x = startOfDay(d);
  if (g === 'week') x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
  if (g === 'month') x.setDate(1);
  return x;
}

function nextBucket(d: Date, g: Granularity): Date {
  const x = new Date(d);
  if (g === 'day') x.setDate(x.getDate() + 1);
  else if (g === 'week') x.setDate(x.getDate() + 7);
  else x.setMonth(x.getMonth() + 1);
  return x;
}

function isoDay(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function bucketLabel(d: Date, g: Granularity, multiYear: boolean): string {
  const mon = MONTHS[d.getMonth()] ?? '';
  if (g === 'month') return multiYear ? `${mon} '${String(d.getFullYear()).slice(2)}` : mon;
  return `${mon} ${d.getDate()}`;
}

/**
 * Bucket dated rows into a continuous series (empty buckets are 0, so the
 * chart has no gaps). `series` maps a series name to a value getter; return
 * 1 to count rows, or an amount to sum.
 */
export function bucketSeries<T>(
  rows: T[],
  getDate: (row: T) => string | number | Date | null | undefined,
  series: Record<string, (row: T) => number>,
  key: RangeKey,
  now: Date = new Date()
): SeriesPoint[] {
  const dated = rows
    .map((r) => ({ r, d: toDate(getDate(r)) }))
    .filter((x): x is { r: T; d: Date } => !!x.d);

  const earliest = dated.reduce<Date | null>((min, x) => (!min || x.d < min ? x.d : min), null);
  const start = rangeStart(key, now) ?? earliest;
  if (!start) return [];

  const g = granularityFor(key, earliest, now);
  const multiYear = start.getFullYear() !== now.getFullYear();
  const names = Object.keys(series);

  const points: SeriesPoint[] = [];
  const index = new Map<string, SeriesPoint>();
  for (let b = bucketStart(start, g); b <= now; b = nextBucket(b, g)) {
    const p: SeriesPoint = { key: isoDay(b), label: bucketLabel(b, g, multiYear) };
    for (const n of names) p[n] = 0;
    points.push(p);
    index.set(p.key, p);
    if (points.length > 400) break; // guard against bad dates
  }

  for (const { r, d } of dated) {
    if (d < start || d > now) continue;
    const p = index.get(isoDay(bucketStart(d, g)));
    if (!p) continue;
    for (const n of names) p[n] = (p[n] as number) + (Number(series[n]?.(r)) || 0);
  }
  return points;
}

/**
 * Calendar days from today until `date`: 0 = later today, 1 = tomorrow.
 * Negative once the moment has passed. null if no date.
 */
export function daysUntil(date: string | Date | null | undefined, now: Date = new Date()): number | null {
  const d = toDate(date);
  if (!d) return null;
  if (d.getTime() < now.getTime()) {
    return Math.min(-1, Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / DAY));
  }
  return Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / DAY);
}

export function deadlineLabel(date: string | Date | null | undefined, now: Date = new Date()): string {
  const n = daysUntil(date, now);
  if (n == null) return 'No deadline';
  if (n < 0) return 'Closed';
  if (n === 0) return 'Closes today';
  if (n === 1) return 'Closes tomorrow';
  return `${n} days left`;
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** 1234 -> "1.2K", 1_500_000 -> "1.5M". */
export function compactNumber(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

/** Share of `part` in `total` as a whole percent, or null when total is 0. */
export function ratio(part: number, total: number): number | null {
  if (!total) return null;
  return Math.round((part / total) * 100);
}
