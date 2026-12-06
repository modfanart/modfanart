const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { db, requireDatabase } = require('../helpers/db');
const { sql } = require('kysely');
const ContestInterestController = require('../../src/modules/contests/controller/contestInterest.controller');
const { notifyOpenedContests } = require('../../src/modules/contests/services/contest-interest.service');

/** Minimal Express-style response double. */
function mockRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

/**
 * "Notify me" on upcoming contests (Explore page): only upcoming contests can
 * be followed, follows are idempotent, and the opened-contest sweep notifies
 * each follower exactly once.
 */
describe('contest interests ("Notify me")', () => {
  const tag = `ci${Date.now()}`;
  let userId;
  let ownerId;
  let brandId;
  let upcomingId;
  let openId;

  before(async () => {
    await requireDatabase();

    const role = await db.selectFrom('roles').select('id').where('name', '=', 'BRAND_OWNER').executeTakeFirst();
    ownerId = (
      await db
        .insertInto('users')
        .values({ username: `${tag}_owner`, email: `${tag}_o@example.com`, role_id: role?.id, status: 'active' })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
    userId = (
      await db
        .insertInto('users')
        .values({ username: `${tag}_fan`, email: `${tag}_f@example.com`, status: 'active' })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
    brandId = (
      await db
        .insertInto('brands')
        .values({ name: `${tag} Brand`, slug: `${tag}-brand`, user_id: ownerId })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;

    // contests.brand_id references users in the old local schema and brands
    // in production; follow whichever the connected database declares.
    const fk = await sql`
      SELECT confrelid::regclass::text AS refs FROM pg_constraint
      WHERE conname = 'contests_brand_id_fkey' AND connamespace = current_schema()::regnamespace
    `.execute(db);
    const contestBrandId = /(^|\.)users$/.test(fk.rows[0]?.refs || '') ? ownerId : brandId;

    const base = {
      description: 'fixture',
      brand_id: contestBrandId,
      visibility: 'public',
      max_entries_per_user: 1,
    };
    upcomingId = (
      await db
        .insertInto('contests')
        .values({
          ...base,
          title: `${tag} Upcoming`,
          slug: `${tag}-upcoming`,
          status: 'published',
          start_date: new Date(Date.now() + 3 * 86_400_000),
          submission_end_date: new Date(Date.now() + 10 * 86_400_000),
        })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
    openId = (
      await db
        .insertInto('contests')
        .values({
          ...base,
          title: `${tag} Open`,
          slug: `${tag}-open`,
          status: 'live',
          start_date: new Date(Date.now() - 86_400_000),
          submission_end_date: new Date(Date.now() + 5 * 86_400_000),
        })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
  });

  after(async () => {
    if (!userId) return;
    await db.deleteFrom('notifications').where('user_id', '=', userId).execute();
    await db.deleteFrom('contest_interests').where('user_id', '=', userId).execute();
    await db.deleteFrom('contests').where('id', 'in', [upcomingId, openId].filter(Boolean)).execute();
    if (brandId) await db.deleteFrom('brands').where('id', '=', brandId).execute();
    await db.deleteFrom('users').where('id', 'in', [userId, ownerId].filter(Boolean)).execute();
  });

  const req = (contestId) => ({ params: { contestId }, user: { id: userId } });

  it('refuses to follow a contest that is already open', async () => {
    const res = mockRes();
    await ContestInterestController.add(req(openId), res);
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.code, 'NOT_UPCOMING');
  });

  it('follows an upcoming contest, idempotently, and lists it', async () => {
    const first = mockRes();
    await ContestInterestController.add(req(upcomingId), first);
    assert.equal(first.statusCode, 201);

    const again = mockRes();
    await ContestInterestController.add(req(upcomingId), again);
    assert.equal(again.statusCode, 201, 'a second press must not error');

    const list = mockRes();
    await ContestInterestController.mine({ user: { id: userId } }, list);
    assert.deepEqual(list.body.contest_ids, [upcomingId]);
  });

  it('unfollows', async () => {
    const res = mockRes();
    await ContestInterestController.remove(req(upcomingId), res);
    assert.equal(res.body.interested, false);

    const list = mockRes();
    await ContestInterestController.mine({ user: { id: userId } }, list);
    assert.deepEqual(list.body.contest_ids, []);
  });

  it('notifies followers once when the contest opens', async () => {
    await ContestInterestController.add(req(upcomingId), mockRes());

    // Still upcoming: nothing to send.
    assert.equal(await notifyOpenedContests({ contestId: upcomingId }), 0);

    await db
      .updateTable('contests')
      .set({ status: 'live', start_date: new Date(Date.now() - 60_000) })
      .where('id', '=', upcomingId)
      .execute();

    assert.equal(await notifyOpenedContests({ contestId: upcomingId }), 1);
    assert.equal(await notifyOpenedContests({ contestId: upcomingId }), 0, 'must not notify twice');

    const notes = await db
      .selectFrom('notifications')
      .select(['type', 'title'])
      .where('user_id', '=', userId)
      .execute();
    assert.equal(notes.length, 1);
    assert.equal(notes[0].type, 'contest_opened');
    assert.match(notes[0].title, /is open for entries/);
  });
});
