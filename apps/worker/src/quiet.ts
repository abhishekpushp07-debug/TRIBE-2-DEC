// VD-118.07 (plan 07): a running drama without a release for 27 days and without a date for the next one: its creator is told, and
// three days later its mark says "on pause" by itself. A release or a new date takes that back (0111), and then it can happen anew.
import type { Pool } from "pg";
import { asWorker } from "./watch/tx";

/** One statement, so nobody is told without a pause and no drama pauses without a word. The next date counts for as long as the release loop still follows it. */
const TELL = `with quiet as (
    select d.id, d.owner_id, last.episode_id from app.dramas d
    cross join lateral (select r.episode_id, r.released_at from app.releases r where r.drama_id = d.id order by r.released_at desc, r.episode_id desc limit 1) last
    cross join lateral app.drama_mark(d) k
    where d.state = 'published' and not d.held and d.pause_at is null and last.released_at < now() - interval '27 days' and k.word = 'running'
      and not exists (select from app.episodes e where e.drama_id = d.id and e.state = 'scheduled' and e.release_at > now() - interval '10 minutes')
    order by d.id limit 100 for no key update of d skip locked),
  told as (insert into app.inbox (account_id, kind, event_key, episode_id, note, ring_at)
    select owner_id, 'quiet', 'quiet:' || id || ':' || pg_current_xact_id(), episode_id, to_char(now() at time zone 'Asia/Kolkata' + interval '3 days', 'YYYY-MM-DD'), now() from quiet)
  update app.dramas d set pause_at = now() + interval '3 days' from quiet where d.id = quiet.id`;

/** One batch. How many creators were told; more may wait until it answers 0. */
export const tellQuiet = (pool: Pool, worker: string): Promise<number> =>
  asWorker(pool, worker, async (c) => (await c.query(TELL)).rowCount ?? 0);
