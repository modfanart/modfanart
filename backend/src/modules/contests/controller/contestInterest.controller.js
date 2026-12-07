// src/modules/contests/controller/contestInterest.controller.js
//
// "Notify me" endpoints (all require a signed-in user):
//   POST   /api/contest/:contestId/interest   follow an upcoming contest
//   DELETE /api/contest/:contestId/interest   stop following it
//   GET    /api/contest/me/interests          ids of contests the user follows

const { db } = require('../../../config');
const { isUpcoming } = require('../services/contest-interest.service');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class ContestInterestController {
  static async add(req, res) {
    try {
      const { contestId } = req.params;
      if (!UUID_RE.test(contestId)) return res.status(400).json({ error: 'Invalid contest id' });

      const contest = await db
        .selectFrom('contests')
        .select(['id', 'status', 'start_date', 'visibility'])
        .where('id', '=', contestId)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!contest || contest.visibility === 'private' || contest.status === 'draft') {
        return res.status(404).json({ error: 'Contest not found' });
      }
      if (!isUpcoming(contest)) {
        return res.status(409).json({ error: 'This contest is not upcoming', code: 'NOT_UPCOMING' });
      }

      await db
        .insertInto('contest_interests')
        .values({ user_id: req.user.id, contest_id: contestId })
        .onConflict((oc) => oc.columns(['user_id', 'contest_id']).doNothing())
        .execute();

      return res.status(201).json({ success: true, interested: true });
    } catch (err) {
      console.error('Add contest interest error:', err);
      return res.status(500).json({ error: 'Failed to save' });
    }
  }

  static async remove(req, res) {
    try {
      const { contestId } = req.params;
      if (!UUID_RE.test(contestId)) return res.status(400).json({ error: 'Invalid contest id' });

      await db
        .deleteFrom('contest_interests')
        .where('user_id', '=', req.user.id)
        .where('contest_id', '=', contestId)
        .execute();

      return res.json({ success: true, interested: false });
    } catch (err) {
      console.error('Remove contest interest error:', err);
      return res.status(500).json({ error: 'Failed to remove' });
    }
  }

  static async mine(req, res) {
    try {
      const rows = await db
        .selectFrom('contest_interests')
        .select('contest_id')
        .where('user_id', '=', req.user.id)
        .where('notified_at', 'is', null)
        .execute();
      return res.json({ contest_ids: rows.map((r) => r.contest_id) });
    } catch (err) {
      console.error('List contest interests error:', err);
      return res.status(500).json({ error: 'Failed to load' });
    }
  }
}

module.exports = ContestInterestController;
