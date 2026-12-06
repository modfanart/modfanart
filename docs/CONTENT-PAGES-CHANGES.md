# Contest, artwork, gallery and contests pages (Moctale-style) — changes (21 Nov 2026)

Builds on the Explore redesign. Moctale's site blocks automated access, so the pattern comes from published descriptions of its title pages:
- a big hero;
- everything clickable (cast, genres, languages);
- actions up front ("Watched", collections);
- a colour-coded community meter;
- reviews;
- zoomable posters;
- "more like this".

## Security and privacy fixes (backend) — ship first
- **Unreviewed artwork was reachable by link.** `GET /api/artwork/:id` only checked "published + approved", which the creator sets themselves. Anyone with the link could open a contest entry the brand never reviewed, while the gallery list correctly hid it. It now applies the same rule as the gallery: a winning entry with finalised licensing. The creator and admins still see their own work.
- **Internal status hidden.** Moderation status is no longer sent to the public; only the creator and admins get `status` and `moderation_status`.
- **Results link token removed from public responses.** `results_share_token` was in every public contest response (detail, list and by-status), so anyone could read results before the brand shared the link. The brand still gets it from the share-link endpoint.
- **Contest briefs and rules were inserted as raw HTML** (a cross-site scripting risk). They're now sanitised with DOMPurify (`lib/utils/rich-text.ts`): formatting is kept, scripts and handlers are stripped, and links open safely.

## Bugs found and fixed on the way
- **Favourites had never worked.** The backend router was never mounted, its sign-in check was commented out, and there was no "is this favourited?" endpoint.
  - Now mounted at `/api/artworks` (requires sign-in).
  - Added `GET /:id/favorite`.
  - Toggling returns the new count.
  - The frontend client is aligned.
- **Brand and collection actions always failed.** `brandApi` and `collectionsApi` read the sign-in token from `localStorage`, which nothing writes, so the backend rejected every signed-in call. That covered following brands, brand settings, brand posts and creating collections. Both now read the token like every other API.
- **Contest page showed "Organizer" instead of the brand.** The detail endpoint didn't include the brand at all.
- **Artwork page credited "by Creator • 1a2b3c4d…"** (a fragment of the database ID) instead of the artist's name.
- **Artwork page's Favourite, Share and Download buttons had no click handlers.**
- **Gallery filters were fake:** "Superhero", "Anime" and the others searched titles for hard-coded words like "hulk", "batman" and "squid". Only 30 pieces ever loaded.
- **Contest edit page** showed "[object Object]" in the categories field.
- **`prose` classes did nothing** because the Tailwind typography plugin isn't installed, so lists in briefs lost their bullets. A `rich-text` style using your tokens replaces it.

## Contest page (`/contest/[slug]`)
- **Hero:** blurred artwork backdrop, artwork you can tap to zoom (with a gallery count), and phase badge.
  - Title, plus "Official contest by {brand}" with logo and a **Follow** button.
  - Clickable info chips: prize pool, entry count, close/open date, entries allowed per artist, and categories (which link to the gallery).
- **One main action for each visitor:**
  - guest → "Log in to enter";
  - fan account → "Artist accounts only";
  - artist → "Submit your art", or "All entries used";
  - upcoming → **Notify me when it opens**;
  - finished → "See the winners".
- **Action card:** sticky beside the content on desktop, with prize pool, countdown (days / hrs / min), the main action, entries used, and Share. On phones it becomes a bar pinned to the bottom of the screen, above the bottom nav for signed-in users.
- **Sections with a sticky "On this page" bar:**
  - Overview: the sanitised brief, plus what you can win.
  - Prizes: grand prize highlighted.
  - Rules: sanitised, or sensible defaults.
  - Timeline: a step tracker that marks where the contest is now.
  - Brand references: zoomable, with ← → keys and swipe.
  - Winners: finalised winning art with placings.
- **Rows:** "More from {brand}" and "Other contests closing soon".

## Artwork page (`/artwork/[id]`)
- **Hero:** blurred backdrop of the art, large zoomable artwork (PDFs still open inline), and a "Back to Gallery" link.
  - Winner badge ("1st place · {contest}") linking to the contest.
  - Artist avatar and @username linking to their portfolio.
  - "Officially licensed by {brand}".
  - Clickable category and #tag chips, which open the gallery filtered to them.
- **Actions:** "License from $X", a **working Favourite** (fills in immediately and updates the count), and Share.
- **Stats:** favourites, views, date added.
- **Owner-only strip:** status, moderation status and a "Manage" link, visible only to the creator.
- **Body:** About (plus every contest the piece won) and Reviews. A licensing card stays beside the content, with plain-English descriptions of each licence type.
- **Rows:** More from @artist · More {brand} fan art · More in {category}. Nothing repeats across rows.
- **Removed:** the Download button, since licensing is the product.

## Gallery (`/gallery`)
- Search (waits until you pause typing), Trending / Newest, **real category chips**, the brand logo row, and pills showing active filters with Clear all.
- Filters live in the URL: `?q=&sort=&category=&brand=&tag=`. Links from artwork and contest pages land on the right view.
- A uniform poster grid that loads more as you scroll, with a "Load more" button as a fallback, a total count, loading outlines, an error retry, and empty states.

## Contests (`/explore/contests`)
- Phase chips with live counts: Open now · Coming up · Judging & winners · All. It opens on "Open now", or on "All" when nothing is open.
- Sort: Closing soonest / Biggest prize / Newest. Brand logo row. All filters live in the URL.
- A poster grid of contest cards. Upcoming contests carry **Notify me**.

## Shared pieces
- **New:**
  - `components/content/` (lightbox, section-nav, share-button, use-require-sign-in)
  - `components/brands/follow-brand-button.tsx`
  - `components/contests/notify-me-button.tsx`
  - `lib/utils/rich-text.ts`
- **Changed:**
  - Explore cards use the shared Follow and Notify buttons.
  - `ContestCard` now handles every phase ("Opens Dec 3", "Judging", "Winners announced"), not just open contests.
- **Layout:** contest and artwork pages sit under the transparent nav like the home page; each hero pads itself past the nav.

## Backend additions
- `GET /api/contest/:id` now also returns:
  - `brand` (id, name, slug, logo, banner, followers)
  - `entry_count`
  - `winners` (finalised only)
- `GET /api/contest` now also returns `brand_logo`.
- `GET /api/artwork/:id` now also returns:
  - `creator` (id, username, avatar; never email)
  - `provenance` (contests it won, with brand)
  - `categories` with names and slugs
  - `is_owner`
- `GET /api/artwork` gained new filters: `creator=<uuid>` and `tag=<slug|name>`.

## Tests
- **`galleryVisibility.test.js`** now also checks:
  - the artwork page shows a finalised winner with the artist and where it won, but no email or internal status;
  - an entry the brand never approved returns 404 to the public but opens for its creator;
  - the contest detail lists finalised winners and never includes the results token;
  - deselecting a winner closes the artwork page too.
- **`discovery.test.js`** now also covers the `creator` and `tag` filters.
- **`artwork-page-links.test.js`** has mocks for the new hooks.
  - Its nav-clearance check now accepts the nav-height padding; the `pt-24` check had been broken since Sprint 2.

## To deploy
No new migration.
1. Restart the backend, which mounts the favourites routes.
2. Run `pnpm install && pnpm build && pnpm test` in the frontend, and `pnpm test` in the backend against the test database.

## Checked here
- All changed backend files and test files pass `node --check`. All 20 new or changed frontend files parse.
- Compared with the previous round: **no new undefined or unused names** (4 old ones fixed).
- Link check: no broken links in live code.
- **Not run:** `next build`, typed `tsc`, and the test suites (no `node_modules` or database here).

## Not done — needs a decision or its own sprint
- **Collections are half built:**
  - no table or routes for adding artworks to a collection;
  - the list endpoint's response shape doesn't match the frontend;
  - private collections are returned to anyone.
  - So there's no "Save to collection" button yet.
- **`/api/artwork/by-creator/:id`** (used for portfolios) still shows every published artwork, not just finalised winners. Whether portfolios should follow the gallery rule is a product decision.
- **Moctale-style fan meter** ("Love it / Like it / Not for me" as percentages) on artworks: still the next big Moctale feature to add.
- **Brand page and artist profile** could get the same treatment next.
