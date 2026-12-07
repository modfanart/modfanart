# Navigation: icons, app launcher, Dashboard in the account menu (21 Nov 2026)

## What changed
- **Icons on nav links**
  - Signed in: Explore (compass) · Contests (trophy) · Gallery (images) · Marketplace (bag).
  - Signed out: Home · For Artists · For Brands · Marketplace · About Us · Book Demo, each with its own icon.
  - The active page gets a tinted pill.
- **App launcher** (grid icon) **replaces the Dashboard button** in the top bar.
  - Opens a dropdown on desktop and a bottom drawer on phones.
  - Tiles are grouped by what you came to do, each with a short description (desktop):
    - **Discover:** Explore, Contests, Gallery, Categories
    - **Community:** Artists, Brands, Collections
    - **Shop:** Marketplace, Pricing
    - **Learn:** For Artists, For Brands, Guidelines, Help
  - The current page is highlighted; picking a tile closes the launcher.
  - Shown to everyone on desktop and to signed-in users on phones. Signed-out phone users get the same tiles inside the ☰ menu under "Browse".
- **Dashboard moved into the account menu**, at the top and highlighted.
  - It shows a line saying what's inside for your role, e.g. artist → "Artworks, entries and earnings", brand → "Contests, entries and licensing".
- **Account menu:** every item has an icon (Judging, Profile, My orders, Settings, Install app, Log out). Items are now real links, so they can be opened in a new tab (they used `router.push`).
- **Signed-out phone menu:** icons on its links, the active page highlighted, the launcher tiles under "Browse", then Log in / Sign up. It closes whenever you tap a link.
- **Layout:**
  - The centre link pill now shows from 1024px wide (icons need the room); below that, the launcher covers navigation.
  - Spacing on the right of the bar is tighter on phones so five icons fit at 375px.

## Files
- **New:** `lib/nav-config.ts`, the single source for nav links and launcher groups.
- **New:** `components/layouts/app-launcher.tsx`, containing `AppLauncher` and `LauncherGrid`.
- **Changed:** `components/layouts/main-nav-new.tsx`, `mobile-menu.tsx`, `components/users/user-nav.tsx`.

## Checked here
- All 5 files parse, with no new undefined or unused names.
- Every launcher and menu route exists in `app/`.
- **Not run:** `next build` and the browser tests (no `node_modules` here).

## Quick QA
1. Desktop, signed in: the grid icon sits where Dashboard was and opens the dropdown. Dashboard is first in the avatar menu.
2. Phone, signed in: the grid icon opens the bottom drawer, and picking a tile closes it.
3. Phone, signed out: ☰ shows the main links with icons, the Browse tiles, then Log in / Sign up.
4. A 768–1023px window: no centre links, and the launcher gives every page.
