# Sprint 3 — changes (21 Nov 2026)

Builds on Sprints 1 and 2.

## Decision: dark mode stays off (for now)
- Some pages still hard-code white surfaces, and I couldn't check them visually, so switching dark mode on would ship broken pages.
- **Removed:** the unused `mode-toggle.tsx`.
- **Kept:** the `.dark` colour settings, now with a note in `styles/globals.css`, so it can be finished later without redoing the palette.
- **To finish it later:**
  1. Replace the remaining `bg-white`/`text-black` and the inline `#fff` text on the dark contest panels.
  2. Turn on `enableSystem` in `ThemeProvider`.
  3. Add a toggle to the account menus.

## Accessibility
- **Labels on icon-only buttons:** 32 `<Button size="icon">` and 7 plain `<button>`s had no name for screen readers. Each now says what it does ("Remove prize", "Decrease quantity", "More actions", "Approve entry", "Remove tag summer", …). None are left unlabelled.
- **FAQ accordions** (For Artists, For Brands) were clickable `<div>`s. They're now real buttons with `aria-expanded`, so keyboard users can open them and screen readers announce open/closed.
- **Upload drop zone** (new submission) can now be reached with Tab and opened with Enter or Space.
- **Hover-only controls** now show on touch screens and when focused with the keyboard:
  - remove-gallery-image (contest edit)
  - remove-from-collection
  - artwork info overlays (gallery, collection)
- **Tiny text:** 9–11px labels on contest results and the upload error raised to 12px.
- **Mobile menu:** links now have 48px-tall tap targets (they were ~20px of bare text), and tapping one closes the menu.

## Loading & empty states
- **New `PageLoader`** (`components/ui/page-loader.tsx`): skeleton rows or a card grid, announced as "Loading" to screen readers. It replaces 9 bare "Loading..." screens (judge views, brand licensing, brand opportunities, pending brand, role switcher, category page, verify account, sign-in-required pages).
- **`EmptyState`:** the default picture was a grey `placeholder.svg` that looked like a broken image. It's now a brand-tinted icon. `showImage` is ignored but still accepted, so nothing breaks.
- **Empty screens now give a next step:**
  - **My Artworks:** "Upload your first artwork" → Upload; the Contests tab → "Browse open contests"; other tabs point back to All.
  - **Brand overview, no posts:** "Write a post" button.
  - **Judge, no contests:** explains that invited contests appear here.

## Images
- 39 images lazy-loaded (`loading="lazy" decoding="async"`). The contest hero is **no longer** lazy-loaded; it was delaying the biggest thing on screen.
- 24 decorative icons had alt text like "icon", "Info", "Award 1". They're now `alt=""`, so screen readers skip them instead of reading "icon, icon, icon".
- **Not converted to `next/image`:** most of these show uploaded artwork and logos from any host, and `next/image` would refuse hosts not in `next.config.js`. Static icons are tiny, so the gain is small.

## PWA — install button
- **`components/pwa/use-pwa-install.ts`:**
  - Catches Chrome/Edge/Android's one-off install prompt as soon as the page loads.
  - Hides the button once installed or when already running as an app.
  - On iOS Safari (which has no prompt) it shows instructions instead.
- **"Install the MOD app"** appears in the site account menu, the dashboard account menu, and the signed-out mobile menu, only when installing is actually possible. Nothing pops up on its own.

## Cleanup
- Removed 4 stray `console.log`s from app code, including one that printed the whole contest form on submit.

## For you to decide or supply
- **For Creators** and **For Creators Info** use a grey `placeholder.svg` as their main image. They need real images, or the pages unpublished if they're unused (neither is in the nav).
- Still open from Sprint 1: switch the admin seller-applications page and compliance section back on, or delete them.
- Web push for contest results and licence approvals needs backend work (VAPID keys, a subscriptions table, a send job). Not started.

## Checked here
- All 50 changed or new TS/TSX files parse.
- Compared with Sprint 2: **no new undefined or unused names.**
- Icon-only buttons without a label: **0**. Link check: 0 broken links in live code.
- **Not run:** `next build`, typed `tsc`, `npm test` (no `node_modules`; network off). Run `pnpm install && pnpm build && pnpm test` before merging.

## Manual QA checklist
1. Screen reader (VoiceOver/NVDA) on the cart: the − and + buttons say "Decrease quantity" / "Increase quantity".
2. Keyboard only on For Brands: Tab to a FAQ, press Enter, it opens.
3. Phone, collection page: the remove (trash) button is visible without hovering.
4. New account → My Artworks: you see "Upload your first artwork" with a button.
5. Throttle the network in DevTools → open the brand Opportunities page: skeleton cards, not "Loading...".
6. Chrome desktop or Android, production build: the avatar menu shows "Install the MOD app" → the install dialog opens → after installing, the item disappears.
7. iPhone Safari, signed out: ☰ menu → "Install the MOD app" → Add to Home Screen instructions.
