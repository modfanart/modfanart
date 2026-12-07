// src/controllers/artwork.controller.js

const Artwork = require("../models/artwork.model");
const ArtworkCategory = require("../models/artworkCategory.model");
const ArtworkPricingTier = require("../models/artworkPricingTier.model");
const CDNFile = require("../../cdn/models/cdn-file.model");
const CDNFileService = require("../../cdn/services/cdn-file.service");
const cdnFileModel = require("../../cdn/models/cdn-file.model");
const { renderPdfThumbnail } = require("../utils/pdf-thumbnail.util");
const { applyPublicArtworkFilter } = require("../artwork.visibility");
const { isAdminUser } = require("../../../common/middleware/require-admin");
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const { db } = require("../../../config");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs/promises");
const { sql } = require("kysely");
class ArtworkController {
  static async createArtwork(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: "No file uploaded",
        });
      }

      const userId = req.user.id;

      const {
        title,
        description,
        category_ids = [],
        pricing_tiers = [],
      } = req.body;

      if (!title?.trim()) {
        return res.status(400).json({
          error: "Title is required",
        });
      }

      const ext = path.extname(req.file.originalname).toLowerCase();

      const allowed = [
        ".jpg",
        ".jpeg",
        ".png",
        ".gif",
        ".webp",
        ".svg",
        ".mp4",
        ".pdf",
      ];

      if (!allowed.includes(ext)) {
        return res.status(400).json({
          error: "Invalid file type",
        });
      }

      const cdnService = new CDNFileService(cdnFileModel);

      let pdfThumbnailUrl = null;
      if (ext === ".pdf") {
        const thumbBuffer = await renderPdfThumbnail(req.file.path);
        if (thumbBuffer) {
          const thumbFilename = `${path.parse(req.file.filename).name}-thumb.png`;
          pdfThumbnailUrl = await cdnService.uploadBufferToCDN(
            thumbBuffer,
            thumbFilename,
            "image/png"
          );
        }
      }

      const cdnFile = await cdnService.createFileRecord(req.file, userId);

      // Create artwork
      const artwork = await Artwork.create(userId, {
        title: title.trim(),
        description: description?.trim() || null,

        file_url: cdnFile.url,
        thumbnail_url: pdfThumbnailUrl || cdnFile.url,
        source_file_url: cdnFile.url,

        status: "draft",
        moderation_status: "pending",
      });


      if (!artwork) {
        return res.status(500).json({
          error: "Failed to create artwork",
        });
      }

      // Categories
      if (Array.isArray(category_ids) && category_ids.length) {
        await Promise.all(
          category_ids.map((categoryId) =>
            ArtworkCategory.assign(artwork.id, categoryId).catch(console.error)
          )
        );
      }

      // Pricing Tiers
      if (Array.isArray(pricing_tiers) && pricing_tiers.length) {
        await Promise.all(
          pricing_tiers.map((tier) => {
            if (
              !["personal", "commercial", "exclusive"].includes(
                tier.license_type
              )
            ) {
              return null;
            }

            return ArtworkPricingTier.create(artwork.id, {
              license_type: tier.license_type,
              price_usd_cents: Number(tier.price_usd_cents) || 0,
              is_active: true,
            }).catch(console.error);
          })
        );
      }

      return res.status(201).json({
        success: true,
        message: "Artwork created successfully",
        artwork: {
          id: artwork.id,
          title: artwork.title,
          status: artwork.status,

          file_url: artwork.file_url,
          thumbnail_url: artwork.thumbnail_url,

          created_at: artwork.created_at,
        },
      });
    } catch (error) {
      console.error("Artwork create error:", error);

      return res.status(500).json({
        error: "Failed to create artwork",
        message: error.message,
      });
    }
  }

  /**
   * GET /artworks/:id
   * Get single artwork (public view) with pricing and categories
   */
  static async getArtwork(req, res) {
    try {
      const { id } = req.params;

      // COM-08: a non-UUID id (/product/1) reached Postgres and came back as
      // a 500. It is simply "not found".
      if (!UUID_RE.test(String(id))) {
        return res.status(404).json({ error: "Artwork not found" });
      }

      const artwork = await Artwork.findById(id);

      if (!artwork || artwork.deleted_at) {
        return res.status(404).json({ error: "Artwork not found or deleted" });
      }

      // SECURITY: this public endpoint returned ANY artwork (drafts, rejected,
      // unlicensed contest entries) including the original source file URL.
      // Only the creator / admins see unpublished work or the source file.
      const isPrivileged =
        !!req.user && (req.user.id === artwork.creator_id || isAdminUser(req.user));
      // Same rule as the public gallery list (artwork.visibility.js): published
      // + approved is something the creator sets themselves, so on its own it
      // let anyone with the link open a contest entry no brand had reviewed.
      // Public now also requires a winning entry with finalized licensing.
      let isPublic = false;
      if (!isPrivileged) {
        const visible = await applyPublicArtworkFilter(
          db.selectFrom("artworks").select("artworks.id").where("artworks.id", "=", id)
        ).executeTakeFirst();
        isPublic = !!visible;
      }
      if (!isPrivileged && !isPublic) {
        return res.status(404).json({ error: "Artwork not found" });
      }

      await Artwork.incrementView(id);

      const pricing = await ArtworkPricingTier.findActiveForArtwork(id);
      const categoryIds = await ArtworkCategory.getCategoryIdsForArtwork(id);

      // Content-page data (artwork page): who made it, where it won, and the
      // category names, so the page can link to each instead of showing ids.
      const creator = await db
        .selectFrom("users")
        .select(["id", "username", "avatar_url"])
        .where("id", "=", artwork.creator_id)
        .executeTakeFirst();

      let provenanceQuery = db
        .selectFrom("contest_entries as ce")
        .innerJoin("contests as c", "c.id", "ce.contest_id")
        .leftJoin("brands as b", "b.id", "c.brand_id")
        .select([
          "c.id as contest_id",
          "c.slug as contest_slug",
          "c.title as contest_title",
          "ce.status as entry_status",
          "ce.rank",
          "b.id as brand_id",
          "b.name as brand_name",
          "b.slug as brand_slug",
          "b.logo_url as brand_logo",
        ])
        .where("ce.artwork_id", "=", id)
        .where("c.deleted_at", "is", null);
      if (!isPrivileged) {
        provenanceQuery = provenanceQuery
          .where("ce.status", "=", "winner")
          .where("ce.licensing_status", "=", "finalized");
      }
      const provenance = await provenanceQuery.orderBy("ce.rank", "asc").execute();

      const categories = categoryIds.length
        ? await db
            .selectFrom("categories")
            .select(["id", "name", "slug"])
            .where("id", "in", categoryIds)
            .execute()
        : [];

      res.json({
        id: artwork.id,
        title: artwork.title,
        description: artwork.description,
        file_url: artwork.file_url,
        thumbnail_url: artwork.thumbnail_url,
        source_file_url: isPrivileged ? artwork.source_file_url : undefined,
        // Internal states are only for the creator/admins.
        status: isPrivileged ? artwork.status : undefined,
        moderation_status: isPrivileged ? artwork.moderation_status : undefined,
        views_count: artwork.views_count + 1,
        favorites_count: artwork.favorites_count,
        creator_id: artwork.creator_id,
        created_at: artwork.created_at,
        updated_at: artwork.updated_at,
        pricing_tiers: pricing,
        category_ids: categoryIds,
        categories,
        creator: creator ?? null,
        provenance,
        is_owner: !!req.user && req.user.id === artwork.creator_id,
      });
    } catch (error) {
      console.error("Get artwork error:", error);
      res.status(500).json({ error: "Failed to fetch artwork" });
    }
  }

  /**
   * PATCH /artworks/:id/publish
   * Publish a draft artwork (creator only)
   */
  static async publishArtwork(req, res) {
    try {
      const { id } = req.params;
      const artwork = await Artwork.findById(id);

      if (!artwork || artwork.deleted_at) {
        return res.status(404).json({ error: "Artwork not found" });
      }

      if (artwork.creator_id !== req.user.id) {
        return res
          .status(403)
          .json({ error: "You can only publish your own artwork" });
      }

      if (artwork.status !== "draft") {
        return res
          .status(400)
          .json({ error: "Only draft artworks can be published" });
      }

      await Artwork.publish(id);

      res.json({
        message: "Artwork published successfully",
        status: "published",
      });
    } catch (error) {
      console.error("Publish artwork error:", error);
      res.status(500).json({ error: "Failed to publish artwork" });
    }
  }

  /**
   * DELETE /artworks/:id
   * Soft delete own artwork
   */
  static async deleteArtwork(req, res) {
    try {
      const { id } = req.params;
      const artwork = await Artwork.findById(id);

      if (!artwork || artwork.deleted_at) {
        return res.status(404).json({ error: "Artwork not found" });
      }

      if (artwork.creator_id !== req.user.id) {
        return res
          .status(403)
          .json({ error: "You can only delete your own artwork" });
      }

      await Artwork.softDelete(id);

      res.json({ message: "Artwork deleted successfully" });
    } catch (error) {
      console.error("Delete artwork error:", error);
      res.status(500).json({ error: "Failed to delete artwork" });
    }
  }

  /**
   * GET /artworks
   * Public: List published artworks (explore/discovery feed)
   */
  static async getArtworks(req, res) {
    try {
      const page = Math.max(1, parseInt(req.query.page) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));
      const offset = (page - 1) * limit;
      const search = req.query.search?.trim();

      // Discovery options (Explore page):
      //   sort=newest (default) | popular   — popular = favourites, then views
      //   since_days=N                       — only artworks created in the last N days
      //   brand=<uuid|slug>                  — artworks tied to that brand
      //   category=<uuid|slug>               — artworks in that category
      const sort = req.query.sort === "popular" ? "popular" : "newest";
      const sinceDaysRaw = parseInt(req.query.since_days);
      const sinceDays =
        Number.isInteger(sinceDaysRaw) && sinceDaysRaw > 0 ? Math.min(sinceDaysRaw, 365) : null;

      let brandId = null;
      const brandParam = req.query.brand?.trim();
      if (brandParam) {
        if (UUID_RE.test(brandParam)) {
          brandId = brandParam;
        } else {
          const b = await db
            .selectFrom("brands")
            .select("id")
            .where("slug", "=", brandParam)
            .executeTakeFirst();
          // Unknown brand: an empty page, not every artwork.
          if (!b) {
            return res.json({
              artworks: [],
              pagination: { page, limit, total: 0, total_pages: 0, has_next: false, has_prev: page > 1 },
            });
          }
          brandId = b.id;
        }
      }
      const categoryParam = req.query.category?.trim() || null;
      // creator=<uuid>: "More from this artist" on the artwork page. Uses this
      // endpoint (public filter applied) rather than /by-creator.
      const creatorParam = UUID_RE.test(req.query.creator || "") ? req.query.creator : null;
      // tag=<slug|name>: tag chips on the artwork page link to /gallery?tag=.
      const tagParam = req.query.tag?.trim() || null;

      // Applied identically to the list and the count query.
      const applyDiscoveryFilters = (q) => {
        if (sinceDays) {
          q = q.where("artworks.created_at", ">=", sql`now() - make_interval(days => ${sinceDays})`);
        }
        if (brandId) {
          // Tied to a brand either by being featured on it (brand_artworks) or
          // by winning one of its contests.
          q = q.where((eb) =>
            eb.or([
              eb.exists(
                eb
                  .selectFrom("brand_artworks")
                  .select(sql`1`.as("one"))
                  .whereRef("brand_artworks.artwork_id", "=", "artworks.id")
                  .where("brand_artworks.brand_id", "=", brandId)
              ),
              eb.exists(
                eb
                  .selectFrom("contest_entries")
                  .innerJoin("contests", "contests.id", "contest_entries.contest_id")
                  .select(sql`1`.as("one"))
                  .whereRef("contest_entries.artwork_id", "=", "artworks.id")
                  .where("contests.brand_id", "=", brandId)
              ),
            ])
          );
        }
        if (creatorParam) {
          q = q.where("artworks.creator_id", "=", creatorParam);
        }
        if (tagParam) {
          q = q.where((eb) =>
            eb.exists(
              eb
                .selectFrom("taggings")
                .innerJoin("tags", "tags.id", "taggings.tag_id")
                .select(sql`1`.as("one"))
                .where("taggings.taggable_type", "=", "artwork")
                .whereRef("taggings.taggable_id", "=", "artworks.id")
                .where((e) => e.or([e("tags.slug", "=", tagParam), e("tags.name", "ilike", tagParam)]))
            )
          );
        }
        if (categoryParam) {
          q = q.where((eb) =>
            eb.exists(
              eb
                .selectFrom("artwork_categories")
                .innerJoin("categories", "categories.id", "artwork_categories.category_id")
                .select(sql`1`.as("one"))
                .whereRef("artwork_categories.artwork_id", "=", "artworks.id")
                .where((e) =>
                  UUID_RE.test(categoryParam)
                    ? e("categories.id", "=", categoryParam)
                    : e("categories.slug", "=", categoryParam)
                )
            )
          );
        }
        return q;
      };

      // MAIN QUERY (public visibility filter applied below)
      let query = db
        .selectFrom("artworks")
        .leftJoin("users", "users.id", "artworks.creator_id")
        .select([
          "artworks.id",
          "artworks.title",
          "artworks.description",
          "artworks.thumbnail_url",
          "artworks.views_count",
          "artworks.favorites_count",
          "artworks.status",
          "artworks.created_at",

          "users.id as creator_id",
          "users.username as creator_username",
          // creator email deliberately NOT selected: this endpoint is public.
          "users.avatar_url as creator_avatar",
        ])
        .where("artworks.deleted_at", "is", null);

      query =
        sort === "popular"
          ? query
              .orderBy("artworks.favorites_count", "desc")
              .orderBy("artworks.views_count", "desc")
              .orderBy("artworks.created_at", "desc")
          : query.orderBy("artworks.created_at", "desc");

      // PUBLIC VISIBILITY FILTER — must stay identical to the count query
      // below, or pagination totals disagree with the rows returned.
      query = applyPublicArtworkFilter(query);
      query = applyDiscoveryFilters(query);

      // SEARCH FILTER
      if (search) {
        query = query.where((eb) =>
          eb.or([
            eb("artworks.title", "ilike", `%${search}%`),
            eb("artworks.description", "ilike", `%${search}%`),
          ])
        );
      }

      // COUNT QUERY (public visibility filter applied below)
      let countQuery = db
        .selectFrom("artworks")
        .where("deleted_at", "is", null);

      countQuery = applyPublicArtworkFilter(countQuery);
      countQuery = applyDiscoveryFilters(countQuery);

      if (search) {
        countQuery = countQuery.where((eb) =>
          eb.or([
            eb("title", "ilike", `%${search}%`),
            eb("description", "ilike", `%${search}%`),
          ])
        );
      }

      const countResult = await countQuery
        .select(db.fn.count("id").as("total"))
        .executeTakeFirst();

      const total = parseInt(countResult?.total || "0");
      const totalPages = Math.ceil(total / limit);

      const rows = await query.limit(limit).offset(offset).execute();

      const artworks = rows.map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        thumbnail_url: a.thumbnail_url,
        views_count: a.views_count,
        favorites_count: a.favorites_count,
        status: a.status,
        created_at: a.created_at,
        creator: a.creator_id
          ? {
              id: a.creator_id,
              username: a.creator_username,
              avatar_url: a.creator_avatar,
            }
          : null,
      }));

      return res.json({
        artworks,
        pagination: {
          page,
          limit,
          total,
          total_pages: totalPages,
          has_next: page < totalPages,
          has_prev: page > 1,
        },
      });
    } catch (error) {
      console.error("Get artworks list error:", error);
      return res.status(500).json({ error: "Failed to fetch artworks" });
    }
  }
  /**
   * GET /artworks/me
   * Authenticated: Get current user's ALL artworks (dashboard / profile management)
   * Supports ?status=published|draft|pending|... filter
   */
  static async getMyArtworks(req, res) {
    try {
      const userId = req.user.id;
      const page = Math.max(1, parseInt(req.query.page) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));
      const offset = (page - 1) * limit;
      const statusFilter = req.query.status?.trim();

      let query = db
        .selectFrom("artworks")
        .select([
          "id",
          "title",
          "description",
          "file_url",
          "thumbnail_url",
          "source_file_url",
          "status",
          "moderation_status",
          "views_count",
          "favorites_count",
          "creator_id",
          "created_at",
          "updated_at",
        ])
        .where("creator_id", "=", userId)
        .where("deleted_at", "is", null)
        .orderBy("created_at", "desc");

      if (statusFilter) {
        const statuses = statusFilter.split(",").map((s) => s.trim());
        query = query.where("status", "in", statuses);
      }

      // Count query
      let countQuery = db
        .selectFrom("artworks")
        .where("creator_id", "=", userId)
        .where("deleted_at", "is", null);

      if (statusFilter) {
        const statuses = statusFilter.split(",").map((s) => s.trim());
        countQuery = countQuery.where("status", "in", statuses);
      }

      const countResult = await countQuery
        .select(db.fn.countAll().as("total"))
        .executeTakeFirst();

      const total = parseInt(countResult?.total || "0");
      const totalPages = Math.ceil(total / limit);

      const artworks = await query.limit(limit).offset(offset).execute();

      res.json({
        artworks,
        pagination: {
          page,
          limit,
          total,
          total_pages: totalPages,
          has_next: page < totalPages,
          has_prev: page > 1,
        },
      });
    } catch (error) {
      console.error("Get my artworks error:", error);
      res.status(500).json({ error: "Failed to fetch your artworks" });
    }
  }

  /**
   * GET /artworks/by-creator/:creatorId
   * Public: Get ONLY published artworks by a specific creator
   * No joins, no extra context — pure artwork list
   */
  static async getArtworksByCreator(req, res) {
    try {
      const { creatorId } = req.params;

      if (!creatorId || typeof creatorId !== "string") {
        return res.status(400).json({ error: "Valid creator ID required" });
      }

      const page = Math.max(1, parseInt(req.query.page) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));
      const offset = (page - 1) * limit;
      const search = req.query.search?.trim();

      // Visitors get the gallery rule (artwork.visibility.js). This used to
      // return every artwork with status 'published' - which the creator sets
      // themselves - so profiles listed contest entries no brand had reviewed,
      // and clicking one opened "Artwork not found" (GET /artwork/:id applies
      // the stricter rule). The creator and admins still see all their
      // published work here.
      const privileged =
        !!req.user && (req.user.id === creatorId || isAdminUser(req.user));
      const sort = req.query.sort === "popular" ? "popular" : "newest";

      const filtered = (q) => {
        q = q
          .where("artworks.creator_id", "=", creatorId)
          .where("artworks.status", "=", "published")
          .where("artworks.deleted_at", "is", null);
        if (!privileged) q = applyPublicArtworkFilter(q);
        if (search) {
          const like = `%${search.replace(/[%_\\]/g, "\\$&")}%`;
          q = q.where((eb) =>
            eb.or([eb("artworks.title", "ilike", like), eb("artworks.description", "ilike", like)])
          );
        }
        return q;
      };

      let query = filtered(
        db.selectFrom("artworks").select([
          "artworks.id",
          "artworks.creator_id",
          "artworks.title",
          "artworks.description",
          "artworks.file_url",
          "artworks.thumbnail_url",
          // source_file_url intentionally omitted: public endpoint (original files are private)
          "artworks.status",
          "artworks.moderation_status",
          "artworks.views_count",
          "artworks.favorites_count",
          "artworks.created_at",
          "artworks.updated_at",
        ])
      );
      query =
        sort === "popular"
          ? query.orderBy("artworks.favorites_count", "desc").orderBy("artworks.views_count", "desc")
          : query.orderBy("artworks.created_at", "desc");

      const countResult = await filtered(db.selectFrom("artworks"))
        .select(db.fn.count("artworks.id").as("total"))
        .executeTakeFirst();

      const total = parseInt(countResult?.total || "0");
      const totalPages = Math.ceil(total / limit);

      const rows = await query.limit(limit).offset(offset).execute();

      const artworks = rows.map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        thumbnail_url: a.thumbnail_url,
        views_count: a.views_count,
        favorites_count: a.favorites_count,
        status: a.status,
        created_at: a.created_at,
        creator: a.creator_id
          ? {
              id: a.creator_id,
              username: a.creator_username,
              avatar_url: a.creator_avatar,
            }
          : null,
      }));

      return res.json({
        artworks,
        pagination: {
          page,
          limit,
          total,
          total_pages: totalPages,
          has_next: page < totalPages,
          has_prev: page > 1,
        },
      });
    } catch (error) {
      console.error("Get artworks list error:", error);
      return res.status(500).json({ error: "Failed to fetch artworks" });
    }
  }
  /**
   * GET /artworks/me
   * Authenticated: Get current user's ALL artworks (dashboard / profile management)
   * Supports ?status=published|draft|pending|... filter
   */
  static async getMyArtworks(req, res) {
    try {
      const userId = req.user.id;
      const page = Math.max(1, parseInt(req.query.page) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));
      const offset = (page - 1) * limit;
      const statusFilter = req.query.status?.trim();

      let query = db
        .selectFrom("artworks")
        .select([
          "id",
          "title",
          "description",
          "file_url",
          "thumbnail_url",
          "source_file_url",
          "status",
          "moderation_status",
          "views_count",
          "favorites_count",
          "creator_id",
          "created_at",
          "updated_at",
        ])
        .where("creator_id", "=", userId)
        .where("deleted_at", "is", null)
        .orderBy("created_at", "desc");

      if (statusFilter) {
        const statuses = statusFilter.split(",").map((s) => s.trim());
        query = query.where("status", "in", statuses);
      }

      // Count query
      let countQuery = db
        .selectFrom("artworks")
        .where("creator_id", "=", userId)
        .where("deleted_at", "is", null);

      if (statusFilter) {
        const statuses = statusFilter.split(",").map((s) => s.trim());
        countQuery = countQuery.where("status", "in", statuses);
      }

      const countResult = await countQuery
        .select(db.fn.countAll().as("total"))
        .executeTakeFirst();

      const total = parseInt(countResult?.total || "0");
      const totalPages = Math.ceil(total / limit);

      const artworks = await query.limit(limit).offset(offset).execute();

      res.json({
        artworks,
        pagination: {
          page,
          limit,
          total,
          total_pages: totalPages,
          has_next: page < totalPages,
          has_prev: page > 1,
        },
      });
    } catch (error) {
      console.error("Get my artworks error:", error);
      res.status(500).json({ error: "Failed to fetch your artworks" });
    }
  }

  /**
   * GET /artworks/by-creator/:creatorId
   * Public: Get ONLY published artworks by a specific creator
   * No joins, no extra context — pure artwork list
   */
  static async getArtworksByCreator(req, res) {
    try {
      const { creatorId } = req.params;

      if (!creatorId || typeof creatorId !== "string") {
        return res.status(400).json({ error: "Valid creator ID required" });
      }

      const page = Math.max(1, parseInt(req.query.page) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));
      const offset = (page - 1) * limit;
      const search = req.query.search?.trim();

      // ────────────────────────────────────────────────
      // MAIN QUERY (STRICT: published only)
      // ────────────────────────────────────────────────

      let query = db
        .selectFrom("artworks")
        .select([
          "id",
          "creator_id",
          "title",
          "description",

          // ✅ IMPORTANT (frontend needs these)
          "file_url",
          "thumbnail_url",
          // source_file_url intentionally omitted: public endpoint (original files are private)


          "status",
          "moderation_status",

          "views_count",
          "favorites_count",

          "created_at",
          "updated_at",
        ])
        .where("creator_id", "=", creatorId)
        .where("status", "=", "published") // 🔥 STRICT FILTER
        .where("deleted_at", "is", null)
        .orderBy("created_at", "desc");

      if (search) {
        query = query.where((eb) =>
          eb.or([
            eb("title", "ilike", `%${search}%`),
            eb("description", "ilike", `%${search}%`),
          ])
        );
      }

      // ────────────────────────────────────────────────
      // COUNT QUERY
      // ────────────────────────────────────────────────

      let countQuery = db
        .selectFrom("artworks")
        .where("creator_id", "=", creatorId)
        .where("status", "=", "published")
        .where("deleted_at", "is", null);

      if (search) {
        countQuery = countQuery.where((eb) =>
          eb.or([
            eb("title", "ilike", `%${search}%`),
            eb("description", "ilike", `%${search}%`),
          ])
        );
      }

      const countResult = await countQuery
        .select(db.fn.count("id").as("total"))
        .executeTakeFirst();

      const total = parseInt(countResult?.total || "0");
      const totalPages = Math.ceil(total / limit);

      // ────────────────────────────────────────────────
      // EXECUTE
      // ────────────────────────────────────────────────

      const artworks = await query.limit(limit).offset(offset).execute();

      // ────────────────────────────────────────────────
      // RESPONSE
      // ────────────────────────────────────────────────

      return res.json({
        artworks,
        pagination: {
          page,
          limit,
          total,
          total_pages: totalPages,
          has_next: page < totalPages,
          has_prev: page > 1,
        },
      });
    } catch (error) {
      console.error("Get artworks by creator error:", error);
      res.status(500).json({ error: "Failed to fetch creator artworks" });
    }
  }
}

module.exports = ArtworkController;
