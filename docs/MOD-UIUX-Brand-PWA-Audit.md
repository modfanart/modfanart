# MOD Platform — UI/UX, Brand & PWA Audit

Audit date: 21 Nov 2026 · Scope: `frontend/` (Next.js 15 app router) from backend.zip · Method: code read + greps + contrast math. Nothing was run in a browser, so layout findings are from code, not screenshots.

Severity: **P0** = broken / users hit it · **P1** = hurts conversion or trust · **P2** = polish / debt

---

## 1. Brand colours — verdict

**The token setup is correct; usage is ~90% correct; a handful of high-traffic pages bypass it.**

### 1a. Token definitions — ✅ correct
`styles/globals.css` tokens convert exactly to the brand hex palette:

| Token | Resolves to | Brand hex | White text on it (WCAG) |
|---|---|---|---|
| `--primary` | #9747ff | #9747ff ✅ | 4.51 — passes AA, only just |
| `--primary-hover` | #7e34df | #8035e0 ✅ (≈) | 6.10 |
| `--success` | #129900 | #129900 ✅ | **3.76 — fails AA for body-size text** |
| `--destructive` | #e0413e | #df403e ✅ | **4.20 — fails AA for body-size text** |
| `--warning` | #ffe500 | #ffe502 ✅ | 1.28 (fill only — correct, `--warning-strong` exists for text) |
| `--info` | #1563d7 | #1563d7 ✅ | 5.62 |

Also: purple text on `primary-subtle` (#f5edff) badges = **3.96, fails AA**.

Fix: add `--success-strong` (~#0e7a00) and `--destructive-strong` (~#c4302e) for buttons with white labels, and use `accent-foreground` (#7a1fd6-ish, already defined as 266 73% 44%) for text on light-purple chips instead of `text-primary`.

### 1b. Usage in live pages
- 2,290 semantic token usages vs ~70 raw-palette/hex usages in **live** code → mostly clean.
- The remaining ~200 off-brand usages are in **unreachable** route files (see §4) — delete those, don't fix them.

**Live pages that break brand (fix these):**

| File | Problem |
|---|---|
| `app/(explore)/explore/contests/new/page.tsx` | **P1.** Whole "Create contest" form has its own CSS: accent **#2563eb (Tailwind blue)**, font **Inter**, own greys/greens/reds. The single most important brand-side flow looks like a different product. Rebuild with `components/ui` + tokens. |
| `app/(explore)/contest/ContestDetailsPage.tsx` | **P1.** ~20 hard-coded colours in inline CSS; primary CTA is **black (#0f0f10)**, not purple; cards hard-coded `#fff` (breaks dark mode). |
| `app/page.tsx` (home) | `bg-[#E9E3F5]`, `bg-[#DCD3F2]` — off-palette lavender. Use `bg-primary-subtle` / `bg-accent`. `text-gray-300` ×4. |
| `for-artists`, `for-brands`, `about`, `for-creators-info` | `bg-[#111]`, `bg-[#F4F4F4]`, `bg-[#f5f5f5]`, `text-gray-300`. Add a `--surface-inverse` token (= mod.darkGray #1e1e1e) and use `bg-muted`. Note the palette's dark is #1e1e1e, pages use #111. |
| `components/analytics/dashboard.tsx`, `app/(dashboard)/dashboard/analytics/page.tsx`, `components/overview.tsx` | Charts use Recharts defaults (#8884d8, #0088FE…) and SB-Admin colours (#4E73DF, #1CC88A). Use `hsl(var(--chart-1..5))`. |
| `components/marketplace/seller/seller-payouts.tsx`, `submission-detail-page.tsx`, `resources/guidelines` | a few `text-green-*/red-*/amber-*` → `text-success` / `text-destructive` / `text-warning-strong`. |
| `app/(gallery)/artwork/[id]/license/page.tsx` | Stripe Element styled with Stripe demo colours (#32325d, #fa755a). Pass token values like `payment-form.tsx` already does. |

Google logo hex in login/signup is correct (Google brand) — leave it.

### 1c. Logo — ❌ inconsistent (P1)
Four different logo sources:
- Top nav: Cloudinary image `…_dwusbj`
- Footer: Vercel-blob `mod-M-logo…png`
- For-brands page: a different Vercel-blob `mod-logo-dark…png`
- Auth layout: local `/public/mod-logo-dark.png`
- Dashboard header: **no logo at all** — a purple square with the letter "M" + "MOD Dashboard"

Fix: one `<Logo variant="full|mark" tone="light|dark" />` component, assets in `/public/brand/`, used everywhere.

### 1d. Typography
- Mona Sans is correctly wired (`--font-sans` → Tailwind `font-sans`). ✅
- `app/globals.css` still exists with `font-family: Arial` and an older purple (268°). It isn't imported (only `styles/globals.css` is), but the comment in `styles/globals.css` says it was deleted — it wasn't. Delete it so nobody imports it by mistake.
- Contest-create page forces Inter (see above).

### 1e. Dark mode — decide
`.dark` tokens exist, but `ThemeProvider` is `defaultTheme="light" enableSystem={false}`, `ModeToggle` isn't rendered anywhere, and there are 82 `bg-white/text-black` + inline `#fff` cards. Either ship it properly (P2) or delete the `.dark` block and `mode-toggle.tsx`. Don't leave it half-done.

---

## 2. UI/UX problems — what can be changed

### Navigation & layout

| # | Sev | Problem | Where | Fix |
|---|---|---|---|---|
| N1 | **P0** | Mobile bottom-nav "Gallery" → `/gallery/featured`, which **doesn't exist (404)** | `components/layouts/mobile-bottom-nav.tsx` | Change to `/gallery` |
| N2 | **P0** | Bottom nav is `fixed` 64px but pages don't add bottom padding → footer and last row of content sit under it for logged-in mobile users (only the marketplace layout has `pb-16`) | layout-wrapper | Add `pb-16 md:pb-0` (+ `env(safe-area-inset-bottom)`) on the wrapper when the bottom nav shows |
| N3 | P1 | Top nav is `fixed` but pages add their own guessed top spacing (`mt-16`, `pt-24`, `pt-28`, none). Cart, collections, `/u/[username]`, contact, 404 have none → content hidden under nav | main-nav-new + pages | Make the nav `sticky` with its own background, or set one `pt-[var(--nav-h)]` in the wrapper and remove per-page hacks |
| N4 | P1 | Nav bar has no background — only the centre pill does. Logo, search, cart float over page content when scrolling | main-nav-new | Add `bg-background/80 backdrop-blur border-b` once scrolled |
| N5 | P1 | Bottom-nav active state: `/explore` uses `startsWith`, so on `/explore/contests` **both** Explore and Contests light up | mobile-bottom-nav | Exact match for `/explore` |
| N6 | P1 | Desktop top-nav active uses exact match, so sub-pages (`/marketplace/cart`, `/explore/contests/123`) highlight nothing | main-nav-new | `startsWith` with the same root exception |
| N7 | P1 | Logged-in users have no "Dashboard" link in the top nav; it's buried in the avatar menu. Logged-out mobile menu has a "Book Demo" vs "Contact" mismatch with desktop | main-nav-new, mobile-menu | Add "Dashboard" as a primary button when signed in; share one links array |
| N8 | P1 | IA differs per surface: desktop auth nav = Explore/Contests/Gallery/Marketplace; bottom nav adds Collections; logged-out nav puts Marketplace between "For Artists" and "For Brands" and makes "Book Demo" a plain link | nav files | One nav config; "Book Demo" as a secondary button for brands |
| N9 | P1 | Footer: 5 links in a non-wrapping flex row → overflows on mobile. No social links, no "For Artists/For Brands" | site-footer | `flex-wrap`, group into columns |
| N10 | P2 | Dead nav variants: `main-nav.tsx` (218 lines) unused | layouts | Delete |

### Dashboard

| # | Sev | Problem | Fix |
|---|---|---|---|
| D1 | P1 | Dashboard header uses a fake "M" square instead of the logo | Use the Logo component |
| D2 | P1 | Avatar menu has only "Return to Web" and "Logout" — no Profile, Settings, Notifications, Orders | Reuse the site `UserNav` items |
| D3 | P1 | No notifications bell inside the dashboard (only on the public site) | Add `NotificationDropdown` to `DashboardHeader` |
| D4 | P1 | Brand sidebar shows **Settings twice** (nav item + bottom button) | Remove bottom button for brand roles |
| D5 | P1 | Sidebar items are `<Link><Button>` — a button inside a link (invalid HTML, double tab stop for keyboard/screen readers) | `<Button asChild><Link/></Button>` |
| D6 | P1 | Mobile drawer: no close button, no focus trap, no `role="dialog"`; hamburger button has no `aria-label` | Use the existing `Sheet` component (as `mobile-menu` does) |
| D7 | P2 | Loading state is a plain "Loading..." text in an empty screen | Skeleton of header + sidebar |
| D8 | P2 | Not signed-in → `router.replace('/login')` drops the page they wanted | `/login?redirect=<pathname>` (login already reads `redirect`) |
| D9 | P2 | Commented-out search in header leaves an empty flex gap | Remove or implement |
| D10 | P2 | Artist "Portfolio" jumps out of the dashboard to `/u/...` with no hint | External-style icon / open in new tab |

### Auth / onboarding

| # | Sev | Problem | Fix |
|---|---|---|---|
| A1 | P1 | **"Remember me" checkbox does nothing** — no `setPersistence` anywhere | Wire to `browserLocalPersistence` / `browserSessionPersistence`, or remove the checkbox |
| A2 | P1 | Signup is 4 steps with no progress indicator ("Step 2 of 4") | Add a stepper; also show step count for artists (3) vs brands (4) |
| A3 | P2 | Default redirect after login is `/` instead of the role dashboard | Default to `getBasePath(user)` |

### Home & marketing pages

| # | Sev | Problem | Fix |
|---|---|---|---|
| H1 | **P1** | Home hero has **no CTA button** — headline + two paragraphs, nothing to click | Two buttons: "Submit your art" (primary) / "For brands" (outline) |
| H2 | P1 | Hero `h1` is fixed `text-5xl` (no responsive size) inside an absolutely-positioned box, and the cards below use `-mt-36` → on small phones the headline/paragraphs overlap the cards | `text-3xl sm:text-4xl md:text-5xl`; normal flow instead of `absolute` |
| H3 | P2 | Hero copy is two long paragraphs of near-duplicate text in `text-sm` grey | One sentence |
| H4 | P2 | `animate-fade-in-up` is used but never defined → no animation | Define the keyframe or remove the class |
| H5 | P2 | "Join the Community" is a `<span>` with `cursor-pointer` styled as a link inside a Link (for-artists ×2) | Style the Link itself |

### Feedback, forms, states

| # | Sev | Problem | Fix |
|---|---|---|---|
| F1 | P1 | Browser `alert()` / `confirm()` used for destructive actions and errors in 10 places (delete entry, delete product, delete variant, remove from collection, winner save error, "Copied!") | `AlertDialog` for confirms, toast for results |
| F2 | P1 | Two toast systems: `use-toast` (28 files) and `sonner` (2 files) → different look/position | Pick one (sonner is simpler) |
| F3 | P1 | ~37 icon-only buttons with no `aria-label` | Add labels |
| F4 | P2 | 10 plain "Loading..." texts; `EmptyState` component exists but only 5 screens use it | Skeletons + EmptyState with a next-step CTA |
| F5 | P2 | 5 hover-only actions (`opacity-0 group-hover:`) — invisible on touch devices | Always visible on mobile (`md:opacity-0 md:group-hover:opacity-100`) |
| F6 | P2 | 47 raw `<img>` tags in live code (no lazy-loading/resizing) | `next/image` |
| F7 | P2 | 6 `console.log` in live components | Remove |

---

## 3. PWA — current state: **not a PWA at all**

Missing: web manifest, service worker, app icons, **even a favicon**, `theme-color`, `viewport` export, apple-touch-icon, offline page. Also note `public/testContests.tsx` is a source file being served publicly — delete it.

### What to add (Next 15 app router — no extra package required)

1. **`app/manifest.ts`** — Next serves it at `/manifest.webmanifest` and links it automatically:
   - `name: "MOD Fan Official"`, `short_name: "MOD"`, `start_url: "/?source=pwa"`, `display: "standalone"`, `background_color: "#ffffff"`, `theme_color: "#9747ff"`, `scope: "/"`.
   - icons: 192, 512, and 512 `maskable` PNG.
   - `shortcuts`: Explore contests, Submit artwork (`/dashboard/artworks/new`), Dashboard, Marketplace.
2. **Icons** in `app/`: `icon.png` (favicon, 32/48), `apple-icon.png` (180), and `/public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (logo mark on purple, safe-zone padded 20%). Source: the "M" mark asset, not the wide wordmark.
3. **`layout.tsx`**: `export const viewport = { themeColor: '#9747ff', width: 'device-width', initialScale: 1, viewportFit: 'cover' }` and `metadata.appleWebApp = { capable: true, title: 'MOD', statusBarStyle: 'default' }`.
4. **Service worker** `public/sw.js`, registered from a small client component:
   - Precache: `/offline`, logo, icons.
   - Network-first for page navigations → fallback to `/offline`.
   - Cache-first for `/_next/static/*` and fonts.
   - Stale-while-revalidate for artwork images (Cloudinary / R2 / `media.modfanofficial.com`), capped at ~200 entries.
   - **Never cache**: `/api/*`, auth/Firebase, Stripe, checkout, cart, dashboard data.
   - Option: Serwist (`@serwist/next`) instead of hand-written — more robust, but needs a package install.
5. **`app/offline/page.tsx`** — branded "You're offline" page with retry.
6. **Headers** in `next.config.js` for `/sw.js`: `Cache-Control: no-cache`, `Service-Worker-Allowed: /`. Current CSP is fine (no `worker-src` restriction).
7. **Mobile shell fixes the PWA depends on**: N2 safe-area padding (standalone mode on iPhone puts the home bar over the bottom nav), N3/N4 sticky nav.
8. **Install prompt**: capture `beforeinstallprompt`, show a small "Install MOD" button in the avatar menu / after first submission — not a pop-up on first visit.
9. **Later (P2)**: web push for contest results / licence approvals — notifications API already exists (`notifyApi`).

Check after shipping: Chrome DevTools → Application → Manifest shows "installable", Lighthouse PWA/best-practices audit, test Add-to-Home-Screen on iOS Safari and Android Chrome.

---

## 4. Dead code that's inflating the problem

`next.config.js` redirects `/artist/*`, `/brand-manager/*`, `/seller/*`, `/judge/*` (except invite), `/admin/*`, `/compliance/*` **before** the filesystem routes, so **~90 page files can never render**. They contain most of the off-brand colours and 26 of the 27 broken links the project's own `scripts/linkcheck.py` reports. Also unused: `components/compliance/*`, `main-nav.tsx`, `debug-nav`, `auth-debug`, `ExampleComponent`, `ai-test-form`, `app/globals.css`, `public/testContests.tsx`.

Deleting them makes the colour/link audits accurate and stops people editing the wrong file.

---

## 5. Suggested order

**Sprint 1 (quick, high impact):** N1, N2, N5, H1, A1, D4, D5, delete dead code (§4), single Logo component, PWA steps 1–3 (manifest, icons, favicon, theme-color).
**Sprint 2:** Contest-create + contest-detail rebuild on tokens, N3/N4 sticky nav, F1 dialogs, F2 one toast, D2/D3 dashboard header, A2 stepper, chart colours, contrast tokens, PWA service worker + offline page.
**Sprint 3:** dark-mode decision, skeletons/empty states, a11y labels, `<img>` → `next/image`, install prompt, web push.
