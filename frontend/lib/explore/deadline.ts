/**
 * Deadline helpers for the Explore page.
 *
 * Urgency colours work like Moctale's colour-coded verdicts: one glance tells
 * you whether to act now. Red under 48 hours, amber under a week, green
 * otherwise.
 */
export type Urgency = 'urgent' | 'soon' | 'relaxed';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export function urgencyOf(end: string | Date, now: number = Date.now()): Urgency {
  const ms = new Date(end).getTime() - now;
  if (ms < 2 * DAY) return 'urgent';
  if (ms < 7 * DAY) return 'soon';
  return 'relaxed';
}

/** "45m left", "18h left", "3d left", "Closed". */
export function timeLeftLabel(end: string | Date, now: number = Date.now()): string {
  const ms = new Date(end).getTime() - now;
  if (ms <= 0) return 'Closed';
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / 60000))}m left`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)}h left`;
  return `${Math.floor(ms / DAY)}d left`;
}

/** "4d 06h" style countdown for the spotlight. */
export function countdownParts(end: string | Date, now: number = Date.now()) {
  const ms = Math.max(0, new Date(end).getTime() - now);
  return {
    days: Math.floor(ms / DAY),
    hours: Math.floor((ms % DAY) / HOUR),
    minutes: Math.floor((ms % HOUR) / 60000),
    done: ms === 0,
  };
}

/** Tailwind classes for an urgency pill (design tokens, AA contrast). */
export const URGENCY_CLASSES: Record<Urgency, string> = {
  urgent: 'bg-destructive-subtle text-destructive-strong',
  soon: 'bg-warning-subtle text-warning-strong',
  relaxed: 'bg-success-subtle text-success-strong',
};
