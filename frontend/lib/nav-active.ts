/**
 * Is `href` the active item for `pathname`?
 *
 * A link is active on its own page and on its sub-pages, unless a more specific
 * sibling link also matches (so /explore is not lit on /explore/contests when
 * a Contests link exists). '/' only matches the home page exactly.
 */
export function isNavActive(pathname: string, href: string, siblings: string[] = []): boolean {
  if (href === '/') return pathname === '/';
  const matches = (h: string) => pathname === h || pathname.startsWith(h + '/');
  if (!matches(href)) return false;
  return !siblings.some((s) => s !== href && s.length > href.length && s.startsWith(href) && matches(s));
}
