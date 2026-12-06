# Explore redesign (Moctale-style) — changes (21 Nov 2026)

Builds on Sprints 1–3.

## Privacy fixes (backend) — ship these first
- **`GET /api/artwork`** (public, no sign-in needed) returned every artist's email as `creator.email`. Removed (`artwork.controller.js`).
- **`GET /api/users/:id`** returned any user's email to any signed-in user. It's now only returned to the user themselves or an admin (`user.controller.js`).
- No frontend screen used either field.

## New Explore page (`/explore`)
Modelled on Moctale's explore: a spotlight, search, filter chips, a "filter by what you follow" row, then rows grouped by what you want to do.

1. **Spotlight:** the five biggest open contests, preferring ones with a hero image.
   - Live countdown (days / hrs / min), "Submit your art", and "About {brand}".
   - Auto-rotates every 7 seconds; pauses on hover, keyboard focus or a hidden tab, and never rotates with reduced motion turned on.
2. **Search:** sticky under the nav. Results appear as you type, grouped into Contests, Fan art, Artists and Brands. Esc clears.
3. **View chips:** For you · Contests · Fan art · Artists · Brands.
4. **Your fandoms:** brand logos as toggles, like Moctale's streaming-service filter. Picking one narrows every contest and fan-art row to that brand, with "Clear filter" and "Visit brand page".
5. **Closing soon:** open contests, nearest deadline first. Colour-coded deadline badge (red under 48h, amber under 7 days, green), prize pool, entry count, brand.
6. **Trending fan art:** most-favourited in the last 30 days. If fewer than 4 pieces qualify, it switches to "Most-loved fan art" (all-time) so the row is never thin.
7. **Coming up:** upcoming contests with a date tile and **Notify me**. Signed-out visitors go to login and come back to Explore.
8. **Fresh fan art:** newest pieces, minus any already shown in Trending.
9. **Rising artists:** links to portfolios. There's no user-follow API yet, so no Follow button.
10. **Popular brands:** **Follow / Following** button, follower count, banner and logo.
11. **Winners announced:** completed contests.
12. **For brands** banner → `/for-brands`.

**Behaviour**
- View and brand filter are kept in the URL (`/explore?view=art&brand=the-librarians`), so filtered pages can be shared and bookmarked.
- Rows with nothing to show hide themselves. If everything is empty, a single message with a next step appears instead.
- Rows swipe on touch with snap points; desktop shows arrow buttons only when there's more to see.
- Loading outlines are shaped like the real cards.
- Everything is reachable by keyboard: chips and fandom toggles report pressed/not pressed, and rows are announced as labelled lists.

**New files**
- `components/explore/explore-rail.tsx`
- `explore-cards.tsx`
- `explore-spotlight.tsx`
- `explore-search.tsx`
- `fandom-row.tsx`
- `lib/explore/deadline.ts`

## Backend additions
**`GET /api/artwork`** gained new query options:
- `sort=popular`: favourites, then views, then newest.
- `since_days=N`: only artworks created in the last N days (maximum 365).
- `brand=<id|slug>`: artworks featured by that brand or that won one of its contests. An unknown slug returns an empty page.
- `category=<id|slug>`: the frontend already sent this, but the backend ignored it.
- All options apply to both the list and the total count, so pagination stays correct.

**"Notify me":**
- **Migration** `20261121000000_add_contest_interests.js`: a `contest_interests` table and an index for the popular sort.
- **Endpoints** (sign-in required):
  - `POST /api/contest/:id/interest`: upcoming contests only, otherwise `409 NOT_UPCOMING`. Pressing it twice does nothing extra.
  - `DELETE /api/contest/:id/interest`
  - `GET /api/contest/me/interests`
- **Sending notifications:** `contest-interest.service.js` notifies everyone waiting once a contest opens. It runs right after a brand sets a contest to live, and every 10 minutes (`index.js`), because contests also open when their start date passes. Each person is notified exactly once, and the notification appears in the bell.

## Bug fixed on the way
- **Follow buttons never updated:** following a brand didn't refresh the "Following" state. It affected the brand page too (`services/api/brands.ts`).

## Tests added (backend, need a test database like the existing ones)
- `tests/contests/contestInterest.test.js`:
  - can't follow an already-open contest;
  - following twice is harmless;
  - list and unfollow work;
  - the sweep sends exactly one notification when a contest opens.
- `tests/artworks/discovery.test.js`:
  - no email in the public listing;
  - every sort and filter combination runs against the real schema;
  - an unknown brand returns an empty page;
  - popular is ordered by favourites.

## To deploy
1. Backend: `pnpm migrate` (adds `contest_interests`), then restart. The 10-minute "Notify me" check starts automatically.
2. Frontend: `pnpm install && pnpm build`.
3. Run the backend tests against the test database: `pnpm test`.

## Checked here
- All changed backend files pass `node --check`. All 10 new or changed frontend files parse, with no new undefined or unused names.
- Deadline labels and urgency colours: 7 of 7 cases correct.
- Link check: no broken links in live code.
- **Not run:** `next build`, typed `tsc`, and the test suites (no `node_modules` or database here).

## Known limits / next ideas
- Public fan art is only brand-approved contest winners, so the art rows will be short until more winners are finalised. They adapt automatically.
- "Your fandoms" shows the 20 most-followed brands, not the brands *you* follow. A `GET /brands/following` endpoint would personalise it.
- Next steps from the plan:
  - a Moctale-style fan meter on fan art ("Love it / Like it / Not for me" shown as percentages);
  - following artists;
  - a "From artists you follow" row.
