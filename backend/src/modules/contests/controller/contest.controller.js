// src/controllers/contest.controller.js
const { db } = require("../../../config");
const { isAdminUser, userCan } = require("../../../common/middleware/require-admin");
const { uniqueSlug } = require("../../../common/utils/slug.util");
const { notifyOpenedContests } = require("../services/contest-interest.service");
// Contest lifecycle. Anything else written to status breaks the public
// catalogue, judging and prize distribution, which switch on these values.
const CONTEST_STATUSES = ["draft", "live", "judging", "completed", "archived"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * results_share_token is the secret behind the public results link
 * (/results/<token>). selectAll() put it in every public contest response, so
 * anyone could read results before the brand chose to share them. The brand
 * gets the link from ContestWinnerController.getShareLink instead.
 */
function withoutSecrets(contest) {
  if (!contest) return contest;
  const { results_share_token, ...rest } = contest;
  return rest;
}
const { sql } = require("kysely");

class ContestController {
  // GET /contests (public + filtered)
  static async getContests(req, res) {
    try {
      const { status, visibility, brandId, search, limit = 20, offset = 0 } = req.query;

      // Public catalogue defaults to public, non-draft contests. A brand's
      // managers (brandId) and workspace staff (?scope=all + contests.manage)
      // also see drafts and private contests.
      const managesBrand =
        !!brandId &&
        ((req.user?.brands || []).some((b) => b.id === brandId) || isAdminUser(req.user));
      const staffScope = req.query.scope === "all" && userCan(req.user, "contests.manage");

      const filtered = (q) => {
        q = q.where("c.deleted_at", "is", null);
        if (staffScope || managesBrand) {
          if (visibility) q = q.where("c.visibility", "=", visibility);
        } else {
          q = q.where("c.visibility", "=", "public").where("c.status", "!=", "draft");
        }
        if (status) q = q.where("c.status", "=", status);
        if (brandId) q = q.where("c.brand_id", "=", brandId);
        if (search) {
          const like = `%${String(search).replace(/[%_]/g, "\\$&")}%`;
          q = q.where((eb) => eb.or([eb("c.title", "ilike", like), eb("c.slug", "ilike", like)]));
        }
        return q;
      };

      const contests = await filtered(
        db.selectFrom("contests as c").leftJoin("brands as b", "b.id", "c.brand_id")
      )
        .selectAll("c") // includes hero_image and gallery
        .select([
          "b.name as brand_name",
          "b.slug as brand_slug",
          "b.logo_url as brand_logo",
          (eb) =>
            eb
              .selectFrom("contest_entries as ce")
              .select(sql`count(*)::int`.as("n"))
              .whereRef("ce.contest_id", "=", "c.id")
              .as("entry_count"),
        ])
        .orderBy("c.created_at", "desc")
        .limit(Math.min(Math.max(Number(limit) || 20, 1), 100))
        .offset(Math.max(Number(offset) || 0, 0))
        .execute();

      const { total } = await filtered(db.selectFrom("contests as c"))
        .select(sql`count(*)::int`.as("total"))
        .executeTakeFirst();

      res.json({ contests: contests.map(withoutSecrets), total });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch contests" });
    }
  }

  // GET /contests/:id
  static async getContest(req, res) {
    try {
      const { id } = req.params;

      // ART-05: links use the contest slug (/submissions/new?contest=<slug>)
      // but this only matched by UUID, so valid contests came back 404 (or
      // 500 from Postgres on a non-UUID). Accept either.
      const contest = await db
        .selectFrom("contests")
        .selectAll()
        .where(UUID_RE.test(id) ? "id" : "slug", "=", id)
        .where("deleted_at", "is", null)
        .executeTakeFirst();

      if (!contest) {
        return res.status(404).json({ error: "Contest not found" });
      }

      // Now that this read is public, drafts / private contests are only
      // visible to the owning brand and admins.
      const isPubliclyVisible =
        contest.visibility === "public" && contest.status !== "draft";
      const isOwner =
        (req.user?.brands || []).some((b) => b.id === contest.brand_id) ||
        isAdminUser(req.user);
      if (!isPubliclyVisible && !isOwner) {
        return res.status(404).json({ error: "Contest not found" });
      }

      // Enrich with categories
      const categoryRows = await db
        .selectFrom("contest_categories")
        .select("category_id")
        .where("contest_id", "=", contest.id)
        .execute();

      const categoryIds = categoryRows.map((r) => r.category_id);

      const categories =
        categoryIds.length > 0
          ? await db
              .selectFrom("categories")
              .select(["id", "name", "slug"])
              .where("id", "in", categoryIds)
              .execute()
          : [];

      // Content-page data: who runs it, how many entries, and the winners
      // the public may see (selected AND licensing finalized — the same gate
      // as the public gallery, see artworks/artwork.visibility.js).
      const brand = await db
        .selectFrom("brands")
        .select(["id", "name", "slug", "logo_url", "banner_url", "followers_count"])
        .where("id", "=", contest.brand_id)
        .executeTakeFirst();

      const entryCountRow = await db
        .selectFrom("contest_entries")
        .select(sql`count(*)::int`.as("n"))
        .where("contest_id", "=", contest.id)
        .executeTakeFirst();

      const winners = await db
        .selectFrom("contest_entries as ce")
        .innerJoin("artworks as a", "a.id", "ce.artwork_id")
        .leftJoin("users as u", "u.id", "ce.creator_id")
        .select([
          "ce.rank",
          "a.id as artwork_id",
          "a.title",
          "a.thumbnail_url",
          "a.file_url",
          "u.username as creator_username",
          "u.avatar_url as creator_avatar",
        ])
        .where("ce.contest_id", "=", contest.id)
        .where("ce.status", "=", "winner")
        .where("ce.licensing_status", "=", "finalized")
        .where("a.deleted_at", "is", null)
        .orderBy("ce.rank", "asc")
        .execute();

      res.json({
        ...withoutSecrets(contest),
        categories,
        brand: brand ?? null,
        // Older screens read these flat fields.
        brand_name: brand?.name ?? null,
        brand_slug: brand?.slug ?? null,
        brand_logo: brand?.logo_url ?? null,
        entry_count: entryCountRow?.n ?? 0,
        winners,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch contest" });
    }
  }

  // POST /contests - Create New Contest
  static async createContest(req, res) {
    try {
      if (!req.user?.id) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const {
        brand_id,
        title,
        slug: providedSlug,
        description,
        rules,
        prizes,
        start_date,
        submission_end_date,
        voting_end_date,
        judging_end_date,
        visibility = "public",
        status = "draft",
        max_entries_per_user = 3,
        entry_requirements,
        judging_criteria,
        hero_image,
        gallery = [],
        categoryIds = [],
        categories: categoryNames = [],
      } = req.body;

      // Required fields validation
      if (
        !brand_id ||
        !title?.trim() ||
        !description?.trim() ||
        !start_date ||
        !submission_end_date
      ) {
        return res.status(400).json({
          error: "Missing required fields",
          required: [
            "brand_id",
            "title",
            "description",
            "start_date",
            "submission_end_date",
          ],
        });
      }

      // Date validation
      const startDate = new Date(start_date);
      const endDate = new Date(submission_end_date);

      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
        return res.status(400).json({ error: "Invalid date format" });
      }
      if (endDate <= startDate) {
        return res
          .status(400)
          .json({ error: "submission_end_date must be after start_date" });
      }

      // Brand existence check
      const brand = await db
        .selectFrom("brands")
        .select(["id"])
        .where("id", "=", brand_id)
        .executeTakeFirst();

      if (!brand) return res.status(404).json({ error: "Brand not found" });

      const isAuthorized =
        (req.user.brands || []).some((b) => b.id === brand_id) ||
        userCan(req.user, "contests.manage");

      if (!isAuthorized) {
        return res.status(403).json({ error: "Not authorized to create contests for this brand" });
      }

      // Slug generation & uniqueness (shared util; same rules as migration
      // 20261114000000 and enforced by a unique index on live contests).
      const finalSlug = await uniqueSlug(db, "contests", providedSlug || title, {
        fallback: "contest",
      });

      // Additional validations
      if (!CONTEST_STATUSES.includes(status)) {
        return res.status(400).json({ error: `status must be one of ${CONTEST_STATUSES.join(", ")}` });
      }
      if (prizes && !Array.isArray(prizes)) {
        return res.status(400).json({ error: "prizes must be an array" });
      }
      if (entry_requirements && typeof entry_requirements !== "object") {
        return res
          .status(400)
          .json({ error: "entry_requirements must be an object" });
      }
      if (judging_criteria && typeof judging_criteria !== "object") {
        return res
          .status(400)
          .json({ error: "judging_criteria must be an object" });
      }
      if (gallery && !Array.isArray(gallery)) {
        return res.status(400).json({ error: "gallery must be an array" });
      }
      if (hero_image && typeof hero_image !== "string") {
        return res
          .status(400)
          .json({ error: "hero_image must be a string URL" });
      }

      // Transaction
      const result = await db.transaction().execute(async (trx) => {
        const contest = await trx
          .insertInto("contests")
          .values({
            brand_id: brand.id,
            title: title.trim(),
            slug: finalSlug,
            description: description.trim(),
            rules: rules?.trim() || null,

            start_date: startDate,
            submission_end_date: endDate,
            // Were accepted by the form but silently dropped on create.
            voting_end_date: voting_end_date ? new Date(voting_end_date) : null,
            judging_end_date: judging_end_date ? new Date(judging_end_date) : null,

            visibility,
            status,
            max_entries_per_user: Number(max_entries_per_user) || 1,

            judging_criteria: judging_criteria ? JSON.stringify(judging_criteria) : null,

            prizes: prizes ? JSON.stringify(prizes) : null,
            entry_requirements: entry_requirements
              ? JSON.stringify(entry_requirements)
              : null,

            // NEW FIELDS
            hero_image: hero_image?.trim() || null,
            gallery:
              Array.isArray(gallery) && gallery.length > 0
                ? JSON.stringify(gallery)
                : "[]",

            created_at: sql`NOW()`,
            updated_at: sql`NOW()`,
          })
          .returningAll()
          .executeTakeFirstOrThrow();

        // Category mapping. The brand wizard sends `categories` as names
        // (free text); previously only `categoryIds` was read, so every
        // category the brand typed was silently dropped. Accept both.
        const ids = Array.isArray(categoryIds) ? categoryIds.filter((x) => UUID_RE.test(String(x))) : [];
        const names = (Array.isArray(categoryNames) ? categoryNames : [])
          .map((n) => String(n).trim().toLowerCase())
          .filter(Boolean);
        if (ids.length > 0 || names.length > 0) {
          const validCategories = await trx
            .selectFrom("categories")
            .select("id")
            .where((eb) =>
              eb.or([
                ...(ids.length ? [eb("id", "in", ids)] : []),
                ...(names.length
                  ? [eb(sql`lower(name)`, "in", names), eb(sql`lower(slug)`, "in", names)]
                  : []),
              ])
            )
            .execute();

          const rows = validCategories.map((cat) => ({
            contest_id: contest.id,
            category_id: cat.id,
          }));

          if (rows.length > 0) {
            await trx.insertInto("contest_categories").values(rows).execute();
          }
        }

        return contest;
      });

      res.status(201).json({ success: true, data: result });
    } catch (err) {
      console.error("CREATE CONTEST ERROR:", err);
      res.status(500).json({
        error: "Failed to create contest",
        ...(process.env.NODE_ENV !== "production" && { detail: err.message }),
      });
    }
  }

  // PATCH /contests/:id
  static async updateContest(req, res) {
    try {
      const { id } = req.params;

      const existing = await db
        .selectFrom("contests")
        .select(["id", "brand_id"])
        .where("id", "=", id)
        .where("deleted_at", "is", null)
        .executeTakeFirst();

      if (!existing)
        return res.status(404).json({ error: "Contest not found" });

      // SECURITY: this endpoint had no authorization -> any signed-in user
      // could rewrite any contest (prizes, dates, status). Same rule as
      // announceWinners / distributePrizes.
      const canEdit =
        (req.user?.brands || []).some((b) => b.id === existing.brand_id) ||
        req.user?.permissions?.["contests.manage"] ||
        isAdminUser(req.user);
      if (!canEdit) {
        return res.status(403).json({ error: "Not authorized" });
      }

      // Whitelist, because this used to spread req.body straight into .set().
      // The brand edit page always sends `categories`, which is not a column on
      // contests (they live in the contest_categories join table), so Postgres
      // rejected the statement and EVERY save from that page returned 500,
      // whatever field the user had changed. That is what stopped the brand
      // moving a contest into the judging phase, which in turn stopped all
      // scoring. createContest never hit this because it destructures a fixed
      // list of fields.
      //
      // brand_id is deliberately not updatable: reassigning a contest to
      // another brand is not something any screen does, and permitting it here
      // would matter more once this endpoint is authorized (it currently is
      // not, which is tracked separately).
      const UPDATABLE_COLUMNS = [
        "title",
        "slug",
        "description",
        "rules",
        "prizes",
        "start_date",
        "submission_end_date",
        "voting_end_date",
        "judging_end_date",
        "status",
        "visibility",
        "max_entries_per_user",
        "entry_requirements",
        "judging_criteria",
        "winner_announced",
        "hero_image",
        "gallery",
      ];

      const updateData = { updated_at: sql`NOW()` };
      if (req.body.slug !== undefined) {
        // Keep slugs canonical and unique (was written verbatim).
        req.body.slug = await uniqueSlug(db, "contests", req.body.slug, {
          excludeId: id,
          fallback: "contest",
        });
      }
      for (const column of UPDATABLE_COLUMNS) {
        if (req.body[column] !== undefined) updateData[column] = req.body[column];
      }

      // contests.gallery is a text column holding a JSON array string. That is
      // what createContest writes (JSON.stringify, or "[]" when empty) and what
      // the public contest page JSON.parses back out. Handing kysely a raw JS
      // array instead makes node-pg serialise it as a Postgres array literal -
      // {} for an empty gallery, {"a","b"} otherwise - which is not valid JSON,
      // so every later reader either sees nothing or throws. Match createContest.
      if (updateData.gallery !== undefined) {
        if (!Array.isArray(updateData.gallery)) {
          return res.status(400).json({ error: "gallery must be an array" });
        }
        updateData.gallery = JSON.stringify(updateData.gallery);
      }

      if (updateData.status !== undefined && !CONTEST_STATUSES.includes(updateData.status)) {
        return res.status(400).json({ error: `status must be one of ${CONTEST_STATUSES.join(", ")}` });
      }

      // JSON columns: createContest stores these JSON.stringify'd. Passing the
      // raw array/object here made node-pg send a Postgres array literal, so
      // editing prizes or criteria from any screen failed with a 500.
      for (const column of ["prizes", "entry_requirements", "judging_criteria"]) {
        if (updateData[column] !== undefined && updateData[column] !== null) {
          if (column === "prizes" && !Array.isArray(updateData[column])) {
            return res.status(400).json({ error: "prizes must be an array" });
          }
          if (typeof updateData[column] !== "string") updateData[column] = JSON.stringify(updateData[column]);
        }
      }

      if (updateData.max_entries_per_user !== undefined) {
        const maxEntries = Number(updateData.max_entries_per_user);
        if (!Number.isInteger(maxEntries) || maxEntries < 1) {
          return res
            .status(400)
            .json({ error: "max_entries_per_user must be an integer >= 1" });
        }
        updateData.max_entries_per_user = maxEntries;
      }

      const updated = await db
        .updateTable("contests")
        .set(updateData)
        .where("id", "=", id)
        .returningAll()
        .executeTakeFirst();

      // A contest switched to 'live' may have just opened: tell anyone who
      // pressed "Notify me". Fire-and-forget so the edit isn't held up; the
      // timer in index.js catches anything this misses.
      if (updated?.status === "live") {
        notifyOpenedContests({ contestId: updated.id }).catch((e) =>
          console.error("notifyOpenedContests failed:", e.message)
        );
      }

      res.json(updated);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to update contest" });
    }
  }

  // DELETE /contests/:id (soft delete)
  static async deleteContest(req, res) {
    try {
      const { id } = req.params;

      const contest = await db
        .selectFrom("contests")
        .select(["id", "brand_id", "status"])
        .where("id", "=", id)
        .where("deleted_at", "is", null)
        .executeTakeFirst();

      if (!contest) return res.status(404).json({ error: "Contest not found" });

      // Was role === "Admin" (no such role name; roles are upper-case), so
      // only an explicit contests.manage grant could delete.
      const isAdmin = userCan(req.user, "contests.manage");
      let isBrandOwner = false;

      if (!isAdmin) {
        const brand = await db
          .selectFrom("brands")
          .select("id")
          .where("id", "=", contest.brand_id)
          .where("user_id", "=", req.user.id)
          .executeTakeFirst();
        isBrandOwner = !!brand;
      }

      if (!isAdmin && !isBrandOwner) {
        return res.status(403).json({ error: "Not authorized" });
      }

      if (["live", "judging", "completed"].includes(contest.status)) {
        return res.status(400).json({ error: "Cannot delete active contests" });
      }

      await db
        .updateTable("contests")
        .set({
          deleted_at: sql`NOW()`,
          status: "archived",
          updated_at: sql`NOW()`,
        })
        .where("id", "=", id)
        .execute();

      res.status(204).send();
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete contest" });
    }
  }

  // PATCH /contests/:id/announce-winners
  static async announceWinners(req, res) {
    try {
      const { id } = req.params;
      const contest = await db
        .selectFrom("contests")
        .select(["id", "brand_id", "status"])
        .where("id", "=", id)
        .where("deleted_at", "is", null)
        .executeTakeFirst();

      if (!contest) return res.status(404).json({ error: "Contest not found" });

      const isAuthorized =
        (req.user.brands || []).some((brand) => brand.id === contest.brand_id) ||
        req.user?.permissions?.["contests.manage"];
      if (!isAuthorized)
        return res.status(403).json({ error: "Not authorized" });

      if (!["judging", "completed"].includes(contest.status)) {
        return res
          .status(400)
          .json({ error: "Contest must be in judging or completed state" });
      }

      await db
        .updateTable("contests")
        .set({
          status: "completed",
          winner_announced: true,
          updated_at: sql`NOW()`,
        })
        .where("id", "=", id)
        .execute();

      res.json({ message: "Winners announced successfully" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to announce winners" });
    }
  }

  // POST /contests/:id/distribute-prizes
  // GET /contest/me/prizes - prizes the signed-in user has won (GA-25).
  static async getMyPrizes(req, res) {
    try {
      const prizes = await db
        .selectFrom("contest_prizes as p")
        .innerJoin("contests as c", "c.id", "p.contest_id")
        .select([
          "p.id", "p.rank", "p.prize_type", "p.description", "p.amount_cents",
          "p.currency", "p.status", "p.funded_at", "p.paid_at", "p.created_at",
          "c.id as contest_id", "c.title as contest_title", "c.slug as contest_slug",
        ])
        .where("p.winner_id", "=", req.user.id)
        .orderBy("p.created_at", "desc")
        .execute();
      res.json({ prizes });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to load prizes" });
    }
  }

  // GET /contest/:id/prizes - what the brand owes for this contest.
  static async getContestPrizes(req, res) {
    try {
      const contest = await db
        .selectFrom("contests")
        .select(["id", "brand_id"])
        .where("id", "=", req.params.id)
        .where("deleted_at", "is", null)
        .executeTakeFirst();
      if (!contest) return res.status(404).json({ error: "Contest not found" });
      const allowed =
        (req.user.brands || []).some((b) => b.id === contest.brand_id) ||
        req.user?.permissions?.["contests.manage"] ||
        isAdminUser(req.user);
      if (!allowed) return res.status(403).json({ error: "Not authorized" });

      const prizes = await db
        .selectFrom("contest_prizes as p")
        .leftJoin("users as u", "u.id", "p.winner_id")
        .select([
          "p.id", "p.rank", "p.prize_type", "p.amount_cents", "p.currency",
          "p.status", "p.funded_at", "p.paid_at", "u.username as winner_username",
        ])
        .where("p.contest_id", "=", contest.id)
        .orderBy("p.rank", "asc")
        .execute();
      const outstanding = prizes
        .filter((p) => p.status === "awaiting_funding")
        .reduce((sum, p) => sum + Number(p.amount_cents), 0);
      res.json({ prizes, outstanding_cents: outstanding });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to load prizes" });
    }
  }

  static async distributePrizes(req, res) {
    try {
      const { id } = req.params;
      const contest = await db
        .selectFrom("contests")
        .selectAll()
        .where("id", "=", id)
        .where("deleted_at", "is", null)
        .executeTakeFirst();

      if (!contest) return res.status(404).json({ error: "Contest not found" });

      const isAuthorized =
        (req.user.brands || []).some((brand) => brand.id === contest.brand_id) ||
        req.user?.permissions?.["contests.manage"];
      if (!isAuthorized)
        return res.status(403).json({ error: "Not authorized" });

      if (!contest.winner_announced) {
        return res
          .status(400)
          .json({ error: "Winners must be announced first" });
      }

      const winners = await db
        .selectFrom("contest_entries")
        .select(["id", "creator_id", "rank"])
        .where("contest_id", "=", id)
        .where("status", "=", "winner")
        .where("rank", "is not", null)
        .orderBy("rank", "asc")
        .execute();

      if (winners.length === 0) {
        return res.status(400).json({ error: "No winners found" });
      }

      const prizes = contest.prizes || [];
      let awarded = 0;
      for (const winner of winners) {
        const prize = prizes.find((p) => p.rank === winner.rank);
        if (!prize) continue;

        // GA-25: prizes are recorded in contest_prizes (migration
        // 20261114020000) as an obligation the brand must fund. They used to
        // be inserted into `orders` as already 'fulfilled', with buyer_id set
        // to a brand id, and nothing tracked whether money ever moved.
        // ON CONFLICT (entry_id) keeps this idempotent.
        const inserted = await db
          .insertInto("contest_prizes")
          .values({
            contest_id: contest.id,
            entry_id: winner.id,
            winner_id: winner.creator_id,
            brand_id: contest.brand_id,
            rank: winner.rank,
            prize_type: prize.type || "cash",
            description: prize.description || null,
            amount_cents: Math.round((Number(prize.amount_usd) || 0) * 100),
            currency: "USD",
            status: "awaiting_funding",
          })
          .onConflict((oc) => oc.column("entry_id").doNothing())
          .returning("id")
          .executeTakeFirst();
        if (inserted) awarded += 1;
      }

      res.json({
        message: awarded
          ? `${awarded} prize(s) recorded; awaiting funding by the brand`
          : "Prizes were already recorded for these winners",
        winners_count: winners.length,
        prizes_recorded: awarded,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to distribute prizes" });
    }
  }

  // GET /brands/:brandId/contests/judges
  static async getAllContestJudgesByBrandId(req, res) {
    try {
      const { brandId } = req.params;
      const { status, visibility = "public" } = req.query;

      // Authorization (brand owner or admin)
      if (
        req.user.id !== brandId &&
        !req.user?.permissions?.["contests.manage"]
      ) {
        const brand = await db
          .selectFrom("brands")
          .select("user_id")
          .where("id", "=", brandId)
          .executeTakeFirst();
        if (!brand || brand.user_id !== req.user.id) {
          return res.status(403).json({ error: "Not authorized" });
        }
      }

      let query = db
        .selectFrom("contests")
        .leftJoin("contest_judges", "contest_judges.contest_id", "contests.id")
        .leftJoin("users", "users.id", "contest_judges.judge_id")
        .select([
          "contests.id as contest_id",
          "contests.title as contest_title",
          "contests.slug as contest_slug",
          "contests.status",
          "contests.visibility",
          "contests.start_date",
          "contests.submission_end_date",
          "contest_judges.judge_id",
          "users.username as judge_username",
          "users.profile->>'full_name' as judge_name",
          "contest_judges.accepted as judge_accepted",
          "contest_judges.created_at as assigned_at",
        ])
        .where("contests.brand_id", "=", brandId)
        .where("contests.deleted_at", "is", null)
        .where("contests.visibility", "=", visibility)
        .orderBy("contests.created_at", "desc");

      if (status) query = query.where("contests.status", "=", status);

      const rows = await query.execute();

      const contestsMap = new Map();
      for (const row of rows) {
        if (!contestsMap.has(row.contest_id)) {
          contestsMap.set(row.contest_id, {
            id: row.contest_id,
            title: row.contest_title,
            slug: row.contest_slug,
            status: row.status,
            visibility: row.visibility,
            start_date: row.start_date,
            submission_end_date: row.submission_end_date,
            judges: [],
          });
        }
        if (row.judge_id) {
          contestsMap.get(row.contest_id).judges.push({
            user_id: row.judge_id,
            username: row.judge_username,
            name: row.judge_name,
            accepted: row.judge_accepted,
            assigned_at: row.assigned_at,
          });
        }
      }

      res.json({ contests: Array.from(contestsMap.values()) });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch judges" });
    }
  }
  /**
   * DELETE /contests/:id/judges/:userId
   */
  static async removeUserAsJudgeByContestId(req, res) {
    try {
      const { id: contestId, userId } = req.params;

      const contest = await db
        .selectFrom("contests")
        .select(["id", "brand_id", "status"])
        .where("id", "=", contestId)
        .where("deleted_at", "is", null)
        .executeTakeFirst();

      if (!contest) {
        return res.status(404).json({ error: "Contest not found" });
      }

      // Authorization
      if (
        contest.brand_id !== req.user.id &&
        !req.user.permissions?.["contests.manage"]
      ) {
        return res
          .status(403)
          .json({ error: "Not authorized to remove judges" });
      }

      // Optional: prevent removal during active judging
      if (contest.status === "judging") {
        return res.status(400).json({
          error: "Cannot remove judges while contest is in judging phase",
        });
      }

      const deleted = await db
        .deleteFrom("contest_judges")
        .where("contest_id", "=", contestId)
        .where("judge_id", "=", userId)
        .returningAll()
        .executeTakeFirst();

      if (!deleted) {
        return res.status(404).json({ error: "Judge assignment not found" });
      }

      // Optional: delete existing scores by this judge (if desired)
      // await db.deleteFrom('contest_judge_scores').where('entry_id', 'in', ...).where('judge_id', '=', userId)

      // Optional: notify user
      // await Notification.create(userId, 'contest_judge_removed', { ... })

      res.status(200).json({ message: "Judge removed successfully" });
    } catch (err) {
      console.error("REMOVE JUDGE ERROR:", err);
      res.status(500).json({ error: "Failed to remove judge" });
    }
  }
  // GET /contests/by-status
  static async getContestsByStatus(req, res) {
    try {
      const {
        status: requestedStatus,
        visibility: requestedVisibility = "public",
        brand_id,
        page = 1,
        limit = 20,
        sort = "start_date",
        order = "desc",
      } = req.query;

      // Public route: only a brand's own managers (or admins) may list
      // non-public or draft contests.
      const managesBrand =
        !!brand_id &&
        ((req.user?.brands || []).some((b) => b.id === brand_id) || isAdminUser(req.user));
      const visibility = managesBrand ? requestedVisibility : "public";
      const status = !managesBrand && requestedStatus === "draft" ? "__none__" : requestedStatus;

      const validStatuses = [
        "draft",
        "published",
        "live",
        "judging",
        "completed",
        "archived",
      ];
      if (status && status !== "__none__" && !validStatuses.includes(status)) {
        return res.status(400).json({
          error: `Invalid status. Allowed: ${validStatuses.join(", ")}`,
        });
      }

      const pageNum = Math.max(1, Number(page));
      const perPage = Math.min(100, Math.max(1, Number(limit)));
      const offset = (pageNum - 1) * perPage;

      const allowedSort = [
        "created_at",
        "start_date",
        "submission_end_date",
        "judging_end_date",
        "updated_at",
      ];
      const sortField = allowedSort.includes(sort) ? sort : "start_date";
      const sortDir = order.toLowerCase() === "asc" ? "asc" : "desc";

      const contests = await db
        .selectFrom("contests as c")
        .selectAll("c") // ✅ correct way
        .select([
          db
            .selectFrom("contest_entries")
            .whereRef("contest_entries.contest_id", "=", "c.id")
            .select(db.fn.countAll().as("entry_count"))
            .as("entry_count"),
        ])
        // BUG FIX: this builder was never filtered, paginated or executed,
        // so the endpoint returned a serialised query object instead of rows.
        .where("c.deleted_at", "is", null)
        .where("c.visibility", "=", visibility)
        .$if(!managesBrand, (qb) => qb.where("c.status", "!=", "draft"))
        .$if(!!status, (qb) => qb.where("c.status", "=", status))
        .$if(!!brand_id, (qb) => qb.where("c.brand_id", "=", brand_id))
        .orderBy(`c.${sortField}`, sortDir)
        .limit(perPage)
        .offset(offset)
        .execute();
      // Total count
      let countQuery = db
        .selectFrom("contests")
        .select(db.fn.countAll().as("total"))
        .where("deleted_at", "is", null)
        .where("visibility", "=", visibility)
        .$if(!managesBrand, (qb) => qb.where("status", "!=", "draft"));
      if (status) countQuery = countQuery.where("status", "=", status);
      if (brand_id) countQuery = countQuery.where("brand_id", "=", brand_id);

      const { total } = await countQuery.executeTakeFirst();
      const totalCount = Number(total || 0);
      const totalPages = Math.ceil(totalCount / perPage);

      res.json({
        success: true,
        data: contests.map(withoutSecrets),
        pagination: {
          page: pageNum,
          limit: perPage,
          total: totalCount,
          totalPages,
        },
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to fetch contests by status" });
    }
  }

  // GET my submitted contests
  static async getMySubmittedContests(req, res) {
    try {
      const userId = req.user?.id;
      if (!userId)
        return res
          .status(401)
          .json({ success: false, message: "Authentication required" });

      const contests = await db
        .selectFrom("contests as c")
        .innerJoin("contest_entries as e", "e.contest_id", "c.id")
        .leftJoin("contest_entries as me", (join) =>
          join
            .onRef("me.contest_id", "=", "c.id")
            .on("me.creator_id", "=", userId)
        )
        .select([
          "c.id",
          "c.title",
          "c.slug",
          "c.description",
          "c.status",
          "c.start_date",
          "c.submission_end_date",
          "c.created_at",
          "c.hero_image",
          "c.gallery",
          db.fn.count("e.id").as("entry_count"),
          "me.id as entry_id",
          "me.status as entry_status",
          "me.rank as entry_rank",
        ])
        .where("e.creator_id", "=", userId)
        .where("c.deleted_at", "is", null)
        .groupBy([
          "c.id",
          "c.title",
          "c.slug",
          "c.description",
          "c.status",
          "c.start_date",
          "c.submission_end_date",
          "c.created_at",
          "c.hero_image",
          "c.gallery",
          "me.id",
          "me.status",
          "me.rank",
        ])
        .orderBy("c.created_at", "desc")
        .execute();

      res.json({ success: true, contests });
    } catch (err) {
      console.error(err);
      res
        .status(500)
        .json({ success: false, message: "Failed to fetch your submissions" });
    }
  }
}

module.exports = ContestController;
