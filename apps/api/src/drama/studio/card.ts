// VD-601.06, .07: the four numbers at the top of the Studio, for the last day that is finished.
import { unblocked } from "../social/comment-tools";

const [HOUR, INDIA] = [3_600_000, 19_800_000];
/** Yesterday in India, or before two in the morning, while yesterday is still counted, the day before it (VD-610.06). */
export const lastFinishedDay = (now: Date): string =>
  new Date(now.getTime() + INDIA - 26 * HOUR).toISOString().slice(0, 10);

/** Who answers for the channel: its owner, until VD-623 is joined and names the team. */
const team = (row: string) => `${row}.account_id = c.owner_id`;
// A visible first comment of a viewer that nobody of the team has answered. A channel may have a million comments, so only
// its newest ten thousand are looked through.
const UNANSWERED = `select count(*) from (select * from app.comments
      where owner_id = (select owner_id from channel) and state = 'shown' order by created_at desc limit 10000) c
    where c.parent_id is null and not (${team("c")}) and ${unblocked("c.owner_id", "c.account_id")}
      and not exists (select from app.comments a where a.parent_id = c.id and a.state = 'shown' and ${team("a")})`;

/** Beside CHANNEL and the channel's dramas "d" (home-sql.ts); $2 is the day. */
export const CARD = `select json_build_object('day', $2::date, 'views', coalesce(sum(n.views), 0), 'watch_ms', coalesce(sum(n.played_ms), 0),
      'followers', app.new_followers((select id from channel), $2), 'unanswered', (${UNANSWERED}))
    from app.episode_days n where n.day = $2 and n.drama_id in (select id from d)`;
