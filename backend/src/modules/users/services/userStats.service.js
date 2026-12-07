const { db } = require("../../../config");
const { sql } = require("kysely");
const { applyPublicArtworkFilter } = require("../../artworks/artwork.visibility");

/**
 * Numbers and highlights for a public artist profile (/artist/<username>).
 *
 * Before: artworks_count / likes / views summed EVERY artwork the user had
 * made - drafts, rejected work and contest entries no brand had reviewed -
 * so the public profile advertised work nobody could open. Visitors now get
 * the same rule as the gallery (artwork.visibility.js); the owner (and the
 * dashboard) can still ask for everything with { publicOnly: false }.
 */
class UserStatsService {
  static async getUserStats(userId, { publicOnly = true } = {}) {
    let artworks = db
      .selectFrom("artworks")
      .select((eb) => [
        eb.fn.count("artworks.id").as("artworks_count"),
        eb.fn.coalesce(eb.fn.sum("artworks.favorites_count"), sql`0`).as("likes_received"),
        eb.fn.coalesce(eb.fn.sum("artworks.views_count"), sql`0`).as("views_received"),
      ])
      .where("artworks.creator_id", "=", userId)
      .where("artworks.deleted_at", "is", null);
    if (publicOnly) artworks = applyPublicArtworkFilter(artworks);

    const [art, entries] = await Promise.all([
      artworks.executeTakeFirst(),
      db
        .selectFrom("contest_entries")
        .select([
          sql`count(*) filter (where status = 'winner')::int`.as("wins_count"),
          sql`count(*) filter (where status = 'winner' and licensing_status = 'finalized')::int`.as(
            "licensed_count"
          ),
          sql`count(distinct contest_id)::int`.as("contests_entered"),
        ])
        .where("creator_id", "=", userId)
        .executeTakeFirst(),
    ]);

    return {
      artworks_count: Number(art?.artworks_count || 0),
      // No user-follow feature exists yet; kept for API compatibility.
      followers_count: 0,
      following_count: 0,
      likes_received: Number(art?.likes_received || 0),
      views_received: Number(art?.views_received || 0),
      wins_count: Number(entries?.wins_count || 0),
      licensed_count: Number(entries?.licensed_count || 0),
      contests_entered: Number(entries?.contests_entered || 0),
    };
  }

  /**
   * Contest wins to show on the profile: winning entries in public contests
   * whose winners have been announced, newest first, with the brand.
   * Unannounced results stay private.
   */
  static async getPublicWins(userId, limit = 24) {
    const rows = await db
      .selectFrom("contest_entries as ce")
      .innerJoin("contests as c", "c.id", "ce.contest_id")
      .innerJoin("artworks as a", "a.id", "ce.artwork_id")
      .leftJoin("brands as b", "b.id", "c.brand_id")
      .select([
        "ce.id as entry_id",
        "ce.rank",
        "ce.licensing_status",
        "ce.updated_at",
        "c.id as contest_id",
        "c.title as contest_title",
        "c.slug as contest_slug",
        "c.submission_end_date",
        "a.id as artwork_id",
        "a.title as artwork_title",
        "a.thumbnail_url",
        "a.file_url",
        "b.id as brand_id",
        "b.name as brand_name",
        "b.slug as brand_slug",
        "b.logo_url as brand_logo",
      ])
      .where("ce.creator_id", "=", userId)
      .where("ce.status", "=", "winner")
      .where("c.visibility", "=", "public")
      .where("c.winner_announced", "=", true)
      .where("c.deleted_at", "is", null)
      .where("a.deleted_at", "is", null)
      .orderBy("c.submission_end_date", "desc")
      .limit(limit)
      .execute();

    // Only licensed (finalized) winners are public artworks; for the rest,
    // name the win but don't link or show an image nobody else can open.
    return rows.map((r) => {
      const licensed = r.licensing_status === "finalized";
      return {
        entry_id: r.entry_id,
        rank: r.rank,
        licensed,
        contest: { id: r.contest_id, title: r.contest_title, slug: r.contest_slug, ended_at: r.submission_end_date },
        brand: r.brand_id ? { id: r.brand_id, name: r.brand_name, slug: r.brand_slug, logo_url: r.brand_logo } : null,
        artwork: licensed
          ? { id: r.artwork_id, title: r.artwork_title, thumbnail_url: r.thumbnail_url || r.file_url }
          : null,
      };
    });
  }
}

module.exports = UserStatsService;
