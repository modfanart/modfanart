const express = require("express");
const { requirePermission } = require("../../common/middleware/require-admin");
const router = express.Router();

const brandController = require("./controller/brand.controller");
const { optionalAuth } = require("../../common/middleware/optional-auth");

const {
  ensureBrandAccessMiddleware,
  ensureBrandOwnerMiddleware,
} = require("../../common/middleware/brand.middleware");

const {
  authenticateToken,
  authorize,
} = require("../../common/middleware/auth.middleware");

// ───────────────────────────────────────────────
// PUBLIC / STATIC ROUTES (MUST COME FIRST)
// ───────────────────────────────────────────────

router.get("/", brandController.getAllBrands);

router.get("/my", authenticateToken, brandController.getMyBrands);

// optionalAuth: managers see their own drafts/unreviewed work; the public does not.
router.get("/slug/:slug", optionalAuth, brandController.getBrandBySlug);

// verification requests (brand-side)
router.post(
  "/verification-requests",
  brandController.submitBrandVerificationRequest
);

// admin / internal verification routes
router.get(
  "/verification-requests",
  authenticateToken,
  requirePermission("brands.verify"), // SECURITY: brand managers could read every applicant's contact data
  brandController.getBrandVerificationRequests
);

router.patch(
  "/verification-requests/:requestId/approve",
  authenticateToken,
  requirePermission("brands.verify"), // SECURITY: brand managers could approve their own verification
  brandController.approveBrandVerificationRequest
);

router.patch(
  "/verification-requests/:requestId/reject",
  authenticateToken,
  requirePermission("brands.verify"),
  brandController.rejectBrandVerificationRequest
);

// ───────────────────────────────────────────────
// IMPORTANT: PARAM ROUTES (KEEP BELOW STATIC ROUTES)
// ───────────────────────────────────────────────

router.get("/:id", brandController.getBrand);

router.post("/:id/view", brandController.incrementBrandView);

router.post("/:id/follow", authenticateToken, brandController.followBrand);

router.delete("/:id/follow", authenticateToken, brandController.unfollowBrand);

router.get(
  "/:id/is-following",
  authenticateToken,
  brandController.checkIfFollowing
);

// ───────────────────────────────────────────────
// BRAND CONTENT
// ───────────────────────────────────────────────

router.get("/:brandId/artworks", brandController.getAllBrandArtworks);

router.post(
  "/:brandId/artworks",
  authenticateToken,
  ensureBrandAccessMiddleware(),
  brandController.addArtworkToBrand
);

router.delete(
  "/:brandId/artworks/:artworkId",
  authenticateToken,
  ensureBrandAccessMiddleware(),
  brandController.removeArtworkFromBrand
);

// ───────────────────────────────────────────────
// POSTS
// ───────────────────────────────────────────────

router.get("/:brandId/posts", optionalAuth, brandController.getBrandPosts);

router.get("/:brandId/posts/:postId", brandController.getBrandPost);

router.post(
  "/:brandId/posts",
  authenticateToken,
  ensureBrandAccessMiddleware(),
  brandController.createBrandPost
);

router.patch(
  "/:brandId/posts/:postId",
  authenticateToken,
  ensureBrandAccessMiddleware(),
  brandController.updateBrandPost
);

router.delete(
  "/:brandId/posts/:postId",
  authenticateToken,
  ensureBrandAccessMiddleware(['BRAND_MANAGER', "ADMIN", "SUPER_ADMIN", "DEVELOPER" ]),
  brandController.deleteBrandPost
);

router.patch(
  "/:brandId/posts/:postId/pin",
  authenticateToken,
  ensureBrandAccessMiddleware(['BRAND_MANAGER', "ADMIN", "SUPER_ADMIN", "DEVELOPER" ]),
  brandController.togglePinBrandPost
);

// likes
router.post(
  "/:brandId/posts/:postId/like",
  authenticateToken,
  brandController.likeBrandPost
);

router.delete(
  "/:brandId/posts/:postId/like",
  authenticateToken,
  brandController.unlikeBrandPost
);

// comments
router.get(
  "/:brandId/posts/:postId/comments",
  brandController.getBrandPostComments
);

router.post(
  "/:brandId/posts/:postId/comments",
  authenticateToken,
  brandController.createBrandPostComment
);

router.post(
  "/:brandId/posts/:postId/comments/:commentId/like",
  authenticateToken,
  brandController.likeBrandPostComment
);

router.delete(
  "/:brandId/posts/:postId/comments/:commentId",
  authenticateToken,
  brandController.deleteBrandPostComment
);

// ───────────────────────────────────────────────
// BRAND MANAGEMENT
// ───────────────────────────────────────────────

router.get(
  "/:brandId/managers",
  authenticateToken,
  ensureBrandAccessMiddleware(),
  brandController.getBrandManagers
);

router.post(
  "/:brandId/managers",
  authenticateToken,
  ensureBrandOwnerMiddleware(),
  brandController.assignBrandManager
);

// update brand
router.patch(
  "/:id",
  authenticateToken,
  ensureBrandAccessMiddleware(),
  brandController.updateBrand
);

// delete brand
router.delete(
  "/:id",
  authenticateToken,
  ensureBrandOwnerMiddleware(),
  brandController.deleteBrand
);

// ───────────────────────────────────────────────
// ADMIN CREATION
// ───────────────────────────────────────────────

router.post("/", authenticateToken, requirePermission("brands.manage"), brandController.adminCreateBrand);

// ───────────────────────────────────────────────
// EXPORT
// ───────────────────────────────────────────────

module.exports = router;