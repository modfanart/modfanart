// Favourites on artworks. Mounted at /api/artworks (index.js).
//
// This router existed but was never mounted, and its auth middleware was
// commented out, so favouriting never worked (and would have crashed on
// req.user). The status check (GET) is new: the artwork page needs it to show
// the heart filled in.
const express = require('express');
const FavoriteController = require('./controller/favorite.controller');
const { authenticateToken } = require('../../common/middleware/auth.middleware');

const router = express.Router({ mergeParams: true });

router.use(authenticateToken);

router.get('/me/favorites/artworks', FavoriteController.getMyFavoriteArtworks);
router.get('/:artworkId/favorite', FavoriteController.isFavorited);
router.post('/:artworkId/favorite', FavoriteController.toggleFavorite);

module.exports = router;
