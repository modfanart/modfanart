/**
 * Chart series colours, from the --chart-1..5 tokens in styles/globals.css
 * (brand purple, blue, green, amber, red). Use these instead of Recharts'
 * default palette so charts match the brand and follow dark mode.
 */
export const CHART_COLORS = [
  'hsl(var(--chart-1))',
  'hsl(var(--chart-2))',
  'hsl(var(--chart-3))',
  'hsl(var(--chart-4))',
  'hsl(var(--chart-5))',
] as const;

/** Axis/tick text colour for charts. */
export const CHART_AXIS = 'hsl(var(--muted-foreground))';
