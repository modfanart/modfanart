# Sprint 1 — changes (21 Nov 2026)

Refs (N1, H1, …) point to `MOD-UIUX-Brand-PWA-Audit.md`.

## Navigation
- **N1** Mobile bottom nav "Gallery" → `/gallery` (was `/gallery/featured`, a 404).
- **N2** Signed-in mobile pages reserve the bottom bar's height + iPhone home-bar inset, so the bar no longer covers the footer or the last content.
- **N5/N6** New `lib/nav-active.ts`: one rule for "which tab is active" (own page + sub-pages, the most specific link wins). Used by the bottom nav, top nav and dashboard sidebar. Fixes Explore + Contests both lit, nothing lit on sub-pages, and Store + Products both lit in the dashboard.
- **N4** Top nav gets a blurred background once the page scrolls.
- **N7** Signed-in desktop users get a purple "Dashboard" button in the top nav.
- **N9** Footer links wrap on mobile.
- `aria-current="page"` on active links.

## Logo (one source)
- New `components/brand/logo.tsx` (`variant="full|mark"`, `tone="dark|light"`), assets in `public/brand/`, generated from `public/mod-logo-dark.png`.
- Swapped in: top nav (on a light pill so it reads over photo heroes), footer, auth layout, For Brands page, dashboard header (replaces the "M" square).
- Removed the Cloudinary and Vercel-blob logo URLs from live code. `public/mod-logo-dark.png` is kept in case emails or other sites link to it.

## Dashboard
- **D5** Sidebar items are now one `<a>` each (was a button inside a link).
- **D4** Brand roles no longer see Settings twice; other roles keep the bottom Settings button (now with an icon).
- **D8** Signed-out visitors to `/dashboard/...` return to that page after logging in (uses the existing safe `loginWithReturnTo`).
- Hamburger button has `aria-label`.

## Home
- **H1** Hero now has two CTAs: "Browse open contests" → `/explore/contests`, "Create an account" → `/signup`.
- **H2** Headline scales (`text-3xl → md:text-5xl`) and the hero text is in normal flow, so it no longer overlaps the For Artists/For Brands cards on small phones.
- Fixed a wrong `next/dist/client/link` import.

## Auth
- **A1** "Remember me" works: checked = stay signed in, unchecked = signed out when the browser closes (Firebase persistence; the app restores sessions from Firebase). **Checked by default**, which matches the previous behaviour. For Google sign-in it is applied after the popup so Safari doesn't block it.

## PWA (installable basics)
- `app/manifest.ts` → `/manifest.webmanifest`: name, standalone display, brand-purple theme, 192/512/maskable icons, shortcuts (Contests, Submit artwork, Dashboard, Marketplace).
- `app/favicon.ico`, `app/icon.png`, `app/apple-icon.png` (Next links them automatically) + `public/icons/*`.
- `layout.tsx`: `viewport` export (theme-color #9747ff, `viewportFit: cover`) and `appleWebApp` metadata.
- Not done yet (Sprint 2): service worker, offline page, install button.

## Removed (unreachable or unused)
- `app/(dashboard)/artist|brand-manager|seller|judge/**` (79 files). `next.config.js` already redirects these URLs to `/dashboard/...`, which has its own copies.
- `components/layouts/main-nav.tsx`, `debug-nav`, `auth-debug`, `ExampleComponent`, `ai-test-form`, `app/globals.css`, `public/testContests.tsx` (a source file that was publicly downloadable).
- `tests/edit-contest-page.test.js` now tests the live edit page (`/dashboard/opportunities/[id]/edit`) instead of the deleted copy.
- **Kept on purpose:** `app/(dashboard)/admin/seller-applications` and `app/compliance/**`. They are redirected to `/` today, but there is no other copy. Decide whether to switch them back on or delete them.

## Checked here
- All 15 changed/new TS/TSX files parse; the edited test file passes `node --check`.
- 11/11 cases for the active-tab logic pass.
- `scripts/linkcheck.py`: 0 broken links in live code (16 remain, all inside the switched-off compliance section).
- **Not run:** `next build`, `tsc` with types, `npm test`. These need `node_modules`, which couldn't be installed here. Run `pnpm install && pnpm build && pnpm test` before merging.

## Manual QA checklist
1. iPhone, signed in: footer visible above the bottom bar; Gallery tab opens.
2. `/explore/contests`: only Contests is highlighted.
3. Home on a 375px screen: headline and buttons don't overlap the cards.
4. Login with the box unchecked → close the browser → reopen: signed out. Checked: still signed in.
5. Chrome DevTools → Application → Manifest: icons load, no errors.
6. Dashboard as a brand manager: one Settings link; as a seller: Store isn't lit on Products.
