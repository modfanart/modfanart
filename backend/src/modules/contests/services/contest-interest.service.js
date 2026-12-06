// src/modules/contests/services/contest-interest.service.js
//
// "Notify me" for upcoming contests. A contest opens for entries when
// status = 'live' AND start_date <= now < submission_end_date (same rule as
// contestEntry.controller.submitEntry). That can happen because a brand flips
// the status, or simply because start_date passes — so this sweep runs both
// after a contest update and on a timer (index.js).

const { db } = require('../../../config');
const { sql } = require('kysely');
const NotificationModel = require('../../notifications/model/notification.model');

/** Statuses/dates under which a contest is "upcoming" (can be followed). */
function isUpcoming(contest, now = new Date()) {
  if (contest.status === 'published') return true;
  if (contest.status === 'live' && contest.start_date && new Date(contest.start_date) > now) {
    return true;
  }
  return false;
}

/**
 * Notify everyone waiting on a contest that is now open. Idempotent: each row
 * is claimed by setting notified_at in the same statement that selects it, so
 * two sweeps running at once can't double-notify.
 * @returns {Promise<number>} notifications sent
 */
async function notifyOpenedContests({ contestId = null } = {}) {
  const claimed = await sql`
    UPDATE contest_interests ci
       SET notified_at = now()
      FROM contests c
     WHERE ci.contest_id = c.id
       AND ci.notified_at IS NULL
       AND c.deleted_at IS NULL
       AND c.status = 'live'
       AND (c.start_date IS NULL OR c.start_date <= now())
       AND (c.submission_end_date IS NULL OR c.submission_end_date > now())
       ${contestId ? sql`AND c.id = ${contestId}` : sql``}
    RETURNING ci.user_id, c.id AS contest_id, c.title, c.slug
  `.execute(db);

  let sent = 0;
  for (const row of claimed.rows) {
    try {
      await NotificationModel.create({
        user_id: row.user_id,
        type: 'contest_opened',
        title: `${row.title} is open for entries`,
        body: 'You asked us to tell you when this contest opened. Submit your fan art before the deadline.',
        data: { contest_id: row.contest_id, slug: row.slug, url: `/contest/${row.contest_id}` },
      });
      sent += 1;
    } catch (err) {
      // Leave the row claimed: a missed notification is better than a loop
      // that retries (and spams) on every sweep.
      console.error('contest_opened notification failed:', err.message);
    }
  }
  return sent;
}

module.exports = { isUpcoming, notifyOpenedContests };
