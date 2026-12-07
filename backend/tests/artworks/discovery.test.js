const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const { requireDatabase } = require('../helpers/db');
const ArtworkController = require('../../src/modules/artworks/controller/artwork.controller');

function makeRes() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      if (this.statusCode === null) this.statusCode = 200;
      return this;
    },
  };
}

async function list(query) {
  const res = makeRes();
  await ArtworkController.getArtworks({ query }, res);
  return res;
}

/**
 * Explore page options on GET /api/artwork. Visibility itself is covered by
 * galleryVisibility.test.js; this checks that every new option produces valid
 * SQL against the real schema (list and count), and that the public listing no
 * longer exposes creators' email addresses.
 */
describe('public artworks: discovery options', () => {
  before(async () => {
    await requireDatabase();
  });

  it('never includes a creator email', async () => {
    const res = await list({ limit: '50' });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    for (const a of res.body.artworks) {
      assert.equal(a.creator?.email, undefined, `artwork ${a.id} leaked an email`);
    }
  });

  for (const query of [
    { sort: 'popular' },
    { sort: 'popular', since_days: '7' },
    { sort: 'newest', since_days: '30' },
    { brand: crypto.randomUUID() },
    { category: crypto.randomUUID() },
    { category: `no-such-category-${Date.now()}` },
    { creator: crypto.randomUUID() },
    { tag: `no-such-tag-${Date.now()}` },
    { sort: 'popular', since_days: '9999', brand: crypto.randomUUID(), category: 'x' },
  ]) {
    it(`accepts ${JSON.stringify(query)}`, async () => {
      const res = await list({ ...query, limit: '5' });
      assert.equal(res.statusCode, 200, JSON.stringify(res.body));
      assert.ok(Array.isArray(res.body.artworks));
      assert.equal(typeof res.body.pagination.total, 'number');
    });
  }

  it('returns an empty page for an unknown brand slug, not every artwork', async () => {
    const res = await list({ brand: `no-such-brand-${Date.now()}` });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.artworks, []);
    assert.equal(res.body.pagination.total, 0);
  });

  it('orders popular results by favourites', async () => {
    const res = await list({ sort: 'popular', limit: '20' });
    const favs = res.body.artworks.map((a) => a.favorites_count ?? 0);
    assert.deepEqual(favs, [...favs].sort((x, y) => y - x));
  });
});
