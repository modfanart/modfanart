# Sprint 2 — changes (21 Nov 2026)

Builds on Sprint 1. Refs point to `MOD-UIUX-Brand-PWA-Audit.md`.

## Brand colours
**New tokens** (`styles/globals.css` + `tailwind.config.js`):
- `success-strong` #0f8000 and `destructive-strong` #c62d2a: same hues as brand green and red, darkened to pass WCAG AA as text and under white labels.
  - Green: was 3.76 → now 5.11.
  - Red: was 4.20 → now 5.51.
- `inverse` / `inverse-foreground` / `inverse-muted`: the dark marketing bands (mod.darkGray #1e1e1e), replacing `bg-[#111]` and `text-gray-300`.
- `--nav-h`: the height of the site nav.

**Applied:**
- All solid `text-/bg-success` and `text-/bg-destructive` usages switched to the strong shades: 227 changes in 70 files. Tints like `bg-success/10` are unchanged.
- Button `destructive` variant uses the strong red. There's a new `success` button variant.
- Badges: `success` and `brand` badges now pass contrast (brand badge text goes from 3.96 to 7.22).
- **Create-contest form** now uses the brand: purple instead of Tailwind blue, Mona Sans instead of Inter, and your greys, green and red. A new contest's default accent colour is MOD purple; brands can still change it.
- **Contest detail page:**
  - The main buttons are brand purple. "Submit Your Artwork" was grey-on-dark; the details button was black.
  - Dark panels use `inverse`.
  - Cards use `card`, so they'll follow dark mode later.
- **Home, For Artists, For Brands, About, For Creators, Guidelines:** off-palette hex and greys replaced with tokens.
  - The home lavender is now `primary-subtle`.
  - The "View Active Contests" button turns purple on hover.
- **Charts:** a new `lib/chart-colors.ts` uses `--chart-1..5` in place of the chart library's default and SB-Admin colours (analytics dashboard, dashboard analytics, overview).
- **Stripe card fields:** a new shared hook `lib/use-stripe-card-style.ts` styles them. The licence checkout no longer uses Stripe's demo colours.
- `animate-fade-in-up` is now defined (it was used but missing), and turns off when the OS "reduce motion" setting is on.
- Last leftovers fixed: loading skeleton, licensing card header, toast close button.

## Feedback & dialogs (F1, F2)
- **New `useConfirm()`** (`components/ui/confirm-dialog.tsx`, mounted once in `layout.tsx`). It replaces every browser `confirm()`:
  - delete post
  - remove from storefront
  - remove from collection
  - delete product
  - delete variant
  - delete entry
  - remove judge
  - "already has an account, assign instead?"
- **Every browser `alert()` became a toast** (judge assignment, winner selection, share link, copy link).
  - When a judge invite email fails, the one-time link is now copied to the clipboard and shown in a toast that stays up for 30 seconds. Before, it was in an alert whose text couldn't be selected.
- **Bug fixed:** the collection page used `sonner`, whose Toaster wasn't mounted, so none of its success or error messages ever showed. It now uses the app's toast system.
- **Bug fixed:** the contact pages mounted a second Toaster, so their messages appeared twice.
- **Removed:**
  - `hooks/use-toast.ts`: an unused duplicate with its own separate store.
  - `components/ui/sonner.tsx`.
- The toast close button is visible on touch screens.

## Navigation & dashboard
- **N3:** the site wrapper now reserves the nav's height on every page, except the full-bleed hero pages built to sit under it (`/`, `/for-artists`, `/for-brands`, `/about`, `/contest/*`).
  - Before, pages guessed their own padding, and several (collections, profile, cart, orders, checkout, contact, 404, explore…) started under the nav.
  - Per-page `pt-24`/`pt-28` hacks were reduced to match.
- **Notifications bell (D3):**
  - Rebuilt the notifications dropdown. The old one was never mounted and only opened on mouse hover; the nav fetched the unread count and showed it nowhere.
  - It now opens on click and works with keyboard and screen readers.
  - Unread badge, mark one or all as read, loading skeleton, a proper empty state, and a link to notification settings (there is no `/notifications` page).
  - It's in both the site nav and the dashboard header.
- **Dashboard account menu (D2):** now has name and email, Dashboard home, Public profile, Settings (the right one for the role), My orders, Back to MOD site, and Log out.
- **Mobile dashboard menu (D6):** now uses the shared `Sheet`, so it has a close button, focus trap, dialog role, Esc to close and scroll lock. The hand-written Esc and scroll-lock code was removed.
- **Dashboard loading (D7):** a skeleton of the dashboard instead of a bare "Loading...".
- **D9:** removed the commented-out search that left an empty gap in the header.

## Sign-up (A2)
- Added "Step X of N · label" with a progress bar.
  - It follows the actual path: Google sign-ups skip the password step, and only brands get the brand-details step.
- "Welcome to Modfanart" → "Welcome to MOD".

## PWA — offline
- **`public/sw.js`:**
  - **Pages always load from the network**, with the cached `/offline` page only as the fallback. HTML is never served from cache, so no stale signed-in pages, prices or contest status.
  - `/_next/static`, `/brand` and `/icons`: served from cache first.
  - Artwork images (`/_next/image` and your image CDNs): shown from cache while being refreshed in the background, capped at 150 images.
  - Not touched: the API, Firebase, Stripe, and any request that changes data.
  - Bump `VERSION` in the file to clear old caches.
- **`app/offline/page.tsx`:** a branded, static offline page with "Try again" (reloads the same page) and "Home". It works without JavaScript.
- **`components/pwa/register-sw.tsx`:** registers the worker in production only.
- **`next.config.js`:** `/sw.js` is never cached by browsers or CDNs.

## Tests touched
- `tests/judge-credentials-dialog.test.js`: dropped the check that the page "still uses alert() elsewhere". It now uses none, which is the goal. The test still checks that the password is never shown in an alert.

## Checked here
- All 101 changed or new TS/TSX files parse. `sw.js` and the edited tests pass `node --check`.
- Compared against Sprint 1 with module resolution off: **no new undefined or unused names** (2 existing ones got fixed along the way).
- Contrast (all pass AA):
  - white on success-strong: 5.11
  - white on destructive-strong: 5.51
  - success-strong on success-subtle: 4.71
  - brand badge: 7.22
  - inverse-muted on inverse: 9.75
- Link check: 0 broken links in live code.
- Off-brand colour scan of live code: 0 left (excluding the switched-off compliance section and dev tools).
- **Not run:** `next build`, typed `tsc`, `npm test`, because `node_modules` couldn't be installed here (network off). Run `pnpm install && pnpm build && pnpm test` before merging.

## Manual QA checklist
1. Create a contest: the form is purple, Mona Sans, with no blue.
2. Open a live contest: "Submit Your Artwork" is purple; a closed contest shows a muted "Submissions Closed".
3. Delete a product or entry: a branded dialog appears with a red Delete button; Esc cancels.
4. Collection page, add or remove artwork: a toast now appears.
5. Contact form: the message appears once.
6. Bell: with unread notifications the badge shows; click opens; "Mark all read" clears the badge; works on a phone.
7. Phone, dashboard: the ☰ menu has an ✕, Esc closes it, and the page behind doesn't scroll.
8. Sign up as artist (3 steps), as brand (4), with Google (no password step).
9. Pages that used to sit under the nav (collections, a profile, cart, 404): the heading is fully visible. Home, For Artists, For Brands and About still have the hero image under the nav.
10. Production build → DevTools → Application → Service Workers shows `sw.js` active. Go offline (Network → Offline), open a new page: the MOD offline page appears. Back online, "Try again" works. In Cache Storage, no `api.modfanofficial.com` entries.
