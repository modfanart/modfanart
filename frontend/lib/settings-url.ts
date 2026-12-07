// URL scheme for /settings. The section is a bare query key, so links read
// naturally and can carry a value for deep links:
//
//   /settings                      Profile
//   /settings?account              Account
//   /settings?notifications        Notifications
//   /settings?orders               Orders (was /marketplace/orders)
//   /settings?orders=<orderId>     One order (was /marketplace/orders/<id>)
//   /settings?addresses            Address book (was /marketplace/addresses)
//   /settings?addresses=new        Address book with the "new address" form open
//   /settings?addresses=<id>       Address book editing that address
//
// Aliases are accepted (?address, ?order, ?profile) and the old ?tab=<id> form
// still works; the page rewrites both to the canonical spelling above.

export const SETTINGS_SECTIONS = ['profile', 'account', 'notifications', 'orders', 'addresses'] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

const ALIASES: Record<string, SettingsSection> = {
  profile: 'profile',
  account: 'account',
  notifications: 'notifications',
  notification: 'notifications',
  orders: 'orders',
  order: 'orders',
  addresses: 'addresses',
  address: 'addresses',
};

export interface SettingsLocation {
  section: SettingsSection;
  /** Value carried by the section key: an order id, an address id or "new". */
  value: string | null;
  /** The query key that selected the section, as written in the URL. */
  key: string | null;
}

type ParamsLike = { get(name: string): string | null; keys(): IterableIterator<string> | Iterable<string> };

/** Read the section (and its value) from the query string. */
export function parseSettingsQuery(params: ParamsLike): SettingsLocation {
  for (const key of params.keys()) {
    const section = ALIASES[key.toLowerCase()];
    if (section) {
      const v = (params.get(key) ?? '').trim();
      return { section, value: v || null, key };
    }
  }
  // Legacy ?tab=<id>
  const tab = params.get('tab');
  const legacy = tab ? ALIASES[tab.toLowerCase()] : undefined;
  if (legacy) return { section: legacy, value: null, key: null };
  return { section: 'profile', value: null, key: null };
}

/** Canonical link to a settings section, e.g. settingsHref('orders', id). */
export function settingsHref(section: SettingsSection, value?: string | null): string {
  if (section === 'profile') return '/settings';
  return value ? `/settings?${section}=${encodeURIComponent(value)}` : `/settings?${section}`;
}

/**
 * True when the URL selects a section the non-canonical way (an alias like
 * ?address, ?profile, or the old ?tab=), so the page should replace it with
 * settingsHref(). Unrelated params never trigger a rewrite.
 */
export function needsCanonicalRewrite(params: { has(name: string): boolean }, loc: SettingsLocation): boolean {
  if (params.has('tab')) return true;
  if (loc.key === null) return false;
  if (loc.section === 'profile') return true; // /settings?profile -> /settings
  return loc.key !== loc.section;
}
