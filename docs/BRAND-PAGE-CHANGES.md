# Brand page (Moctale-style) — changes (21 Nov 2026)

Builds on the content-pages round.

**The Moctale model.** Moctale has no "brand" page, so the closest equivalents are:
- its franchise **clubs**, such as Marvel or Nolan, where fans post, tag titles and upload fan art;
- its people and studio listings, where every name is clickable and leads to more of their work;
- following, which runs through profiles.

The MOD brand page combines both: a studio page (everything the brand runs, all clickable) and a fan club (follow it, read its updates, see the fans' licensed work).

## Security and privacy fixes (backend) — ship first
- **Unreviewed artwork listed on brand pages.** `GET /api/brands/slug/:slug` attached every artwork linked to the brand, including drafts and contest entries no brand had reviewed. The public now gets the gallery rule (a winning entry with finalised licensing). Brand managers still see everything.
- **Inactive brands were public.** Pending, suspended and deactivated brands could be opened by anyone who knew the URL. They now return 404 to the public; managers can still open their own.
- **Draft posts leaked two ways:** through `?withPosts=true` on the brand endpoint, and through `GET /api/brands/:id/posts?drafts=true`, where anyone could pass the flag. The public now only ever gets published posts.
- `verification_request_id` is no longer sent to the public.

## Bug fixed
- **The brand dashboard's "Drafts" tab was always empty.** The dashboard never sent `drafts=true`, so drafts never came back. Managers now get their drafts automatically (the posts route uses `optionalAuth`).

## New brand page (`/brand/[slug]`)
- **Hero:**
  - Banner backdrop, big logo, name with an "Official brand" badge, and a short description.
  - Stats: followers · contests run · prizes offered · licensed designs.
  - Follow (works now that the token bug is fixed), Share, and Manage (managers only).
- **"Open now" spotlight:** the brand's soonest-closing open contest, with prize pool, time left and "Enter the contest", plus how many more are open.
- **Sticky "On this page" bar:** Contests · Fan art · Artists · Updates · Merch · About.
- **Contests:** Open now / Coming up / Past & winners, with counts. It opens on the first tab that has contests. Upcoming contests carry **Notify me**.
- **Licensed fan art:** the brand's most-favourited licensed winners, with "See all N" opening the gallery filtered to the brand. "Featured by {brand}" shows below when the brand has featured pieces.
- **Artists who've won with {brand}:** avatars with a design count, linking to portfolios.
- **Updates:** the brand's posts, pinned first.
  - "Read more" for long posts and zoomable images.
  - Like and comment counts.
  - Managers also see their drafts, labelled as such.
- **Official merch:** the brand's products, with "Visit store".
- **About:**
  - full description;
  - on MOD since;
  - website, showing its hostname;
  - social links (only `http(s)` links are rendered, and they open safely in a new tab).
- **More brands on MOD** row with Follow buttons.
- The hero sits under the transparent nav like the other content pages.

## Backend additions
- `GET /api/brands/slug/:slug` now also returns:
  - `stats`: `contests_count`, `open_contests_count`, `prizes_offered_usd`, `licensed_winners_count`
  - `is_manager`
- `Brand.findBySlug(slug, { publicOnly })` applies the public rules unless the caller manages the brand.

## Shared changes
- `ArtworkCard` accepts `className`, so it can fill grid cells as well as rails.

## Tests
New `backend/tests/brands/brandPage.test.js`:
- The public doesn't see unreviewed artwork or draft posts, and gets stats.
- A manager sees their own unreviewed artwork and drafts.
- A pending brand returns 404 to the public but opens for its manager.
- `?drafts=true` no longer shows drafts to the public, while managers get them.

## To deploy
No migration; restart the backend. Then run `pnpm build && pnpm test` in the frontend and `pnpm test` in the backend.

## Checked here
- Backend files and the new test pass `node --check`. All changed frontend files parse.
- Compared with the previous round: **no new undefined or unused names**.
- Link check: no broken links in live code.
- **Not run:** `next build`, typed `tsc`, and the test suites (no `node_modules` or database).

## Ideas for later
- Liking and commenting on brand posts from the brand page (the API supports it; the page only shows counts for now).
- "Your fandoms" on Explore could use the brands *you* follow once there's a `GET /brands/following` endpoint.
- The artist profile page could get the same treatment next.
