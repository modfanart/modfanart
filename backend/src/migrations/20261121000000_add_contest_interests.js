// src/migrations/20261121000000_add_contest_interests.js
//
// "Notify me" on upcoming contests (Explore page). One row per user per
// contest. notified_at is set once the user has been told the contest is open,
// so the sweep in contest-interest.service.js never notifies twice.

const { sql } = require('kysely');

async function up(db) {
  await sql`
    CREATE TABLE IF NOT EXISTS contest_interests (
      user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      contest_id  uuid NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
      created_at  timestamptz NOT NULL DEFAULT now(),
      notified_at timestamptz,
      PRIMARY KEY (user_id, contest_id)
    )
  `.execute(db);

  // The sweep only ever looks at rows still waiting for a notification.
  await sql`
    CREATE INDEX IF NOT EXISTS contest_interests_pending_idx
      ON contest_interests (contest_id) WHERE notified_at IS NULL
  `.execute(db);

  // Explore's "Trending fan art" sorts by favourites then views.
  await sql`
    CREATE INDEX IF NOT EXISTS artworks_popular_idx
      ON artworks (favorites_count DESC, views_count DESC, created_at DESC)
      WHERE deleted_at IS NULL
  `.execute(db);
}

async function down(db) {
  await sql`DROP INDEX IF EXISTS artworks_popular_idx`.execute(db);
  await sql`DROP TABLE IF EXISTS contest_interests`.execute(db);
}

module.exports = { up, down };
