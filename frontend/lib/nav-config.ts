import {
  Building2,
  CalendarCheck,
  Compass,
  FolderHeart,
  HelpCircle,
  Home,
  Images,
  Info,
  LayoutGrid,
  type LucideIcon,
  Palette,
  ScrollText,
  ShoppingBag,
  Tag,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';

/**
 * One source for site navigation: the top nav, the mobile menu and the app
 * launcher all read from here, so a page is renamed or added in one place.
 */
export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** One line for launcher tiles. */
  description?: string;
};

/** Top nav, signed in. */
export const AUTH_LINKS: NavItem[] = [
  { label: 'Explore', href: '/explore', icon: Compass },
  { label: 'Contests', href: '/explore/contests', icon: Trophy },
  { label: 'Gallery', href: '/gallery', icon: Images },
  { label: 'Marketplace', href: '/marketplace', icon: ShoppingBag },
];

/** Top nav and mobile menu, signed out. */
export const PUBLIC_LINKS: NavItem[] = [
  { label: 'Home', href: '/', icon: Home },
  { label: 'For Artists', href: '/for-artists', icon: Palette },
  { label: 'For Brands', href: '/for-brands', icon: Building2 },
  { label: 'Marketplace', href: '/marketplace', icon: ShoppingBag },
  { label: 'About Us', href: '/about', icon: Info },
  { label: 'Book Demo', href: '/contact/sales', icon: CalendarCheck },
];

/** App launcher: every browsable part of MOD, grouped by what you came to do. */
export const LAUNCHER_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Discover',
    items: [
      { label: 'Categories', href: '/categories', icon: Tag, description: 'Browse by theme' },
    ],
  },
  {
    title: 'Community',
    items: [
      { label: 'Artists', href: '/explore/artists', icon: Palette, description: 'Creators on MOD' },
      {
        label: 'Brands',
        href: '/explore/brands',
        icon: Building2,
        description: 'Official IP holders',
      },
    ],
  },
];

export const LAUNCHER_ICON = LayoutGrid;
