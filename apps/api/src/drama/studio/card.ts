// VD-601.06, .07: the four numbers at the top of the Studio, for the last day that is finished.
import { systemClock } from "@tribe/policy";

const [HOUR, INDIA] = [3_600_000, 19_800_000];
/** Yesterday in India, or before two in the morning, while yesterday is still counted, the day before it (VD-610.06). */
export const lastFinishedDay = (now = systemClock.now()): string =>
  new Date(now.getTime() + INDIA - 26 * HOUR).toISOString().slice(0, 10);

/** Beside CHANNEL and the channel's dramas "d" (home-sql.ts); $2 is the day. */
export const CARD = `select json_build_object('day', $2::date, 'views', coalesce(sum(n.views), 0), 'watch_ms', coalesce(sum(n.played_ms), 0),
      'followers', app.new_followers((select id from channel), $2), 'unanswered', app.unanswered((select id from channel)))
    from app.episode_days n where n.day = $2 and n.drama_id in (select id from d)`;
