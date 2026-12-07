const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { db, requireDatabase } = require('../helpers/db');
const BrandController = require('../../src/modules/brands/controller/brand.controller');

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

/**
 * Public brand page (GET /brands/slug/:slug and /brands/:id/posts).
 * Before: any brand was public whatever its status, every linked artwork was
 * listed (drafts, entries no brand reviewed), drafts came back with
 * ?withPosts=true, and ?drafts=true showed drafts to anyone — while the
 * brand's own dashboard never got them.
 */
describe('brand page: what the public and managers see', () => {
  const tag = `bp${Date.now()}`;
  let ownerId;
  let activeId;
  let pendingId;
  let artworkId;

  const manager = () => ({ id: ownerId, brands: [{ id: activeId }, { id: pendingId }] });

  before(async () => {
    await requireDatabase();
    const role = await db.selectFrom('roles').select('id').where('name', '=', 'BRAND_OWNER').executeTakeFirst();
    ownerId = (
      await db
        .insertInto('users')
        .values({ username: `${tag}_owner`, email: `${tag}@example.com`, role_id: role?.id, status: 'active' })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
    activeId = (
      await db
        .insertInto('brands')
        .values({ name: `${tag} Active`, slug: `${tag}-active`, user_id: ownerId, status: 'active' })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
    pendingId = (
      await db
        .insertInto('brands')
        .values({ name: `${tag} Pending`, slug: `${tag}-pending`, user_id: ownerId, status: 'pending' })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;

    // Self-published artwork with no winning entry: not public.
    artworkId = (
      await db
        .insertInto('artworks')
        .values({
          creator_id: ownerId,
          title: `${tag} unreviewed`,
          file_url: `https://example.com/${tag}.png`,
          status: 'published',
          moderation_status: 'approved',
        })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
    await db.insertInto('brand_artworks').values({ brand_id: activeId, artwork_id: artworkId }).execute();

    await db
      .insertInto('brand_posts')
      .values([
        { brand_id: activeId, title: `${tag} live`, content: 'hello', status: 'published' },
        { brand_id: activeId, title: `${tag} draft`, content: 'secret', status: 'draft' },
      ])
      .execute();
  });

  after(async () => {
    if (activeId) {
      await db.deleteFrom('brand_posts').where('brand_id', '=', activeId).execute();
      await db.deleteFrom('brand_artworks').where('brand_id', '=', activeId).execute();
    }
    if (artworkId) await db.deleteFrom('artworks').where('id', '=', artworkId).execute();
    await db.deleteFrom('brands').where('id', 'in', [activeId, pendingId].filter(Boolean)).execute();
    if (ownerId) await db.deleteFrom('users').where('id', '=', ownerId).execute();
  });

  async function page(slug, user, query = {}) {
    const res = makeRes();
    await BrandController.getBrandBySlug({ params: { slug }, query, user }, res);
    return res;
  }

  it('public: unreviewed artwork and draft posts are hidden; stats are included', async () => {
    const res = await page(`${tag}-active`, undefined, { withPosts: 'true' });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.deepEqual(res.body.artworks.map((a) => a.id), []);
    assert.deepEqual(res.body.posts.map((p) => p.title), [`${tag} live`]);
    assert.equal(res.body.is_manager, false);
    assert.equal(res.body.verification_request_id, undefined);
    assert.equal(typeof res.body.stats.contests_count, 'number');
  });

  it('manager: sees their own unreviewed artwork and drafts', async () => {
    const res = await page(`${tag}-active`, manager(), { withPosts: 'true' });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.artworks.map((a) => a.id), [artworkId]);
    assert.equal(res.body.posts.length, 2);
    assert.equal(res.body.is_manager, true);
  });

  it('a pending brand is not public, but its manager can open it', async () => {
    assert.equal((await page(`${tag}-pending`)).statusCode, 404);
    assert.equal((await page(`${tag}-pending`, manager())).statusCode, 200);
  });

  it('posts: ?drafts=true no longer shows drafts to the public; managers get them', async () => {
    const pub = makeRes();
    await BrandController.getBrandPosts({ params: { brandId: activeId }, query: { drafts: 'true' } }, pub);
    assert.ok(pub.body.every((p) => p.status === 'published'), JSON.stringify(pub.body));

    const mgr = makeRes();
    await BrandController.getBrandPosts({ params: { brandId: activeId }, query: {}, user: manager() }, mgr);
    assert.ok(mgr.body.some((p) => p.status === 'draft'), 'manager should see drafts');
  });
});
