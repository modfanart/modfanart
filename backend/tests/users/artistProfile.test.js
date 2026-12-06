// Public artist profile (/artist/<username>), against a real database.
//
// Before: the profile counted drafts and unreviewed contest entries in its
// public stats, returned users.profile whole, had no contest wins, and the
// portfolio endpoint (/artwork/by-creator) listed published-but-unreviewed
// entries that GET /artwork/:id then refused to open ("Artwork not found").
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { db, requireDatabase } = require('../helpers/db');
const UserController = require('../../src/modules/users/controller/user.controller');
const ArtworkController = require('../../src/modules/artworks/controller/artwork.controller');

function makeRes() {
  return {
    statusCode: null,
    body: null,
    headers: {},
    set(k, v) {
      this.headers[k] = v;
      return this;
    },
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

describe('public artist profile', () => {
  const tag = `ap${Date.now().toString(36)}`;
  let skip = '';
  let artistId;
  let ownerId;
  let brandId;
  let contestId;
  const artworkIds = {};

  before(async () => {
    const gate = await requireDatabase();
    if (gate.skip) {
      skip = gate.reason;
      return;
    }
    const artistRole = await db.selectFrom('roles').select('id').where('name', '=', 'ARTIST').executeTakeFirst();
    const ownerRole = await db.selectFrom('roles').select('id').where('name', '=', 'BRAND_OWNER').executeTakeFirst();
    artistId = (
      await db
        .insertInto('users')
        .values({
          username: `${tag}_Artist`,
          email: `${tag}a@example.com`,
          role_id: artistRole?.id,
          status: 'active',
          bio: 'Fixture artist',
          profile: JSON.stringify({ display_name: 'Fixture', instagram: 'https://instagram.com/x', secret: 'hidden' }),
        })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
    ownerId = (
      await db
        .insertInto('users')
        .values({ username: `${tag}_owner`, email: `${tag}o@example.com`, role_id: ownerRole?.id, status: 'active' })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
    brandId = (
      await db
        .insertInto('brands')
        .values({ name: `${tag} Brand`, slug: `${tag}-brand`, user_id: ownerId, status: 'active' })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
    contestId = (
      await db
        .insertInto('contests')
        .values({
          title: `${tag} Contest`,
          slug: `${tag}-contest`,
          description: 'fixture',
          start_date: new Date(Date.now() - 2 * 86_400_000),
          submission_end_date: new Date(Date.now() - 86_400_000),
          brand_id: brandId,
          status: 'completed',
          visibility: 'public',
          max_entries_per_user: 3,
          winner_announced: true,
        })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;

    // licensed: a finalized winner - public.
    // unreviewed: published by the artist, entry still pending - private.
    // draft: never published - private.
    const seeds = {
      licensed: { artwork: { status: 'published', moderation_status: 'approved' }, entry: { status: 'winner', rank: 1, licensing_status: 'finalized' } },
      unreviewed: { artwork: { status: 'published', moderation_status: 'approved' }, entry: { status: 'pending' } },
      draft: { artwork: { status: 'draft', moderation_status: 'pending' }, entry: null },
    };
    for (const [key, seed] of Object.entries(seeds)) {
      const a = await db
        .insertInto('artworks')
        .values({ creator_id: artistId, title: `${tag} ${key}`, file_url: `https://example.com/${tag}-${key}.png`, ...seed.artwork })
        .returning('id')
        .executeTakeFirstOrThrow();
      artworkIds[key] = a.id;
      if (seed.entry) {
        await db
          .insertInto('contest_entries')
          .values({ contest_id: contestId, artwork_id: a.id, creator_id: artistId, ...seed.entry })
          .execute();
      }
    }
  });

  after(async () => {
    if (skip || !artistId) return;
    const ids = Object.values(artworkIds);
    if (ids.length) {
      await db.deleteFrom('contest_entries').where('artwork_id', 'in', ids).execute();
      await db.deleteFrom('artworks').where('id', 'in', ids).execute();
    }
    if (contestId) await db.deleteFrom('contests').where('id', '=', contestId).execute();
    if (brandId) await db.deleteFrom('brands').where('id', '=', brandId).execute();
    await db.deleteFrom('users').where('id', 'in', [artistId, ownerId].filter(Boolean)).execute();
  });

  async function profileAs(user) {
    const res = makeRes();
    await UserController.getUserByUsername({ params: { username: `${tag}_artist` }, user, db }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    return res.body.user;
  }

  async function portfolioAs(user) {
    const res = makeRes();
    await ArtworkController.getArtworksByCreator({ params: { creatorId: artistId }, query: { limit: '50' }, user }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    return res.body.artworks.map((a) => a.id).sort();
  }

  it('matches the username case-insensitively', async (t) => {
    if (skip) return t.skip(skip);
    const u = await profileAs(undefined);
    assert.equal(u.username, `${tag}_Artist`);
  });

  it('visitors get public-only stats, the win, and the profile allowlist', async (t) => {
    if (skip) return t.skip(skip);
    const u = await profileAs(undefined);
    assert.equal(u.stats.artworks_count, 1, 'only the licensed winner is public');
    assert.equal(u.stats.wins_count, 1);
    assert.equal(u.stats.licensed_count, 1);
    assert.equal(u.wins.length, 1);
    assert.equal(u.wins[0].brand.slug, `${tag}-brand`);
    assert.equal(u.wins[0].artwork.id, artworkIds.licensed);
    assert.deepEqual(u.profile, { display_name: 'Fixture', instagram: 'https://instagram.com/x' });
  });

  it('the owner gets full stats and the full profile blob', async (t) => {
    if (skip) return t.skip(skip);
    const u = await profileAs({ id: artistId });
    assert.equal(u.stats.artworks_count, 3);
    assert.equal(u.profile.secret, 'hidden');
  });

  it('portfolio: visitors see only public work, the owner all published work', async (t) => {
    if (skip) return t.skip(skip);
    assert.deepEqual(await portfolioAs(undefined), [artworkIds.licensed]);
    assert.deepEqual(await portfolioAs({ id: artistId }), [artworkIds.licensed, artworkIds.unreviewed].sort());
  });

  it('sitemap feed lists artists with public work', async (t) => {
    if (skip) return t.skip(skip);
    const res = makeRes();
    await UserController.listPublicArtists({ query: { limit: '5000' }, db }, res);
    assert.equal(res.statusCode, 200);
    assert.ok(res.body.artists.some((a) => a.username === `${tag}_Artist`));
    assert.ok(!res.body.artists.some((a) => a.username === `${tag}_owner`));
  });
});
