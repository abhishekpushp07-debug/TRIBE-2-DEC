// VD-115 (plan 07): what a creator scheduled goes out at its time, lowest number first. An episode whose video is not
// ready, or whose drama still lacks one of the first five or an answer about AI, stays scheduled; its owner's list says why
// (rows.ts in the API).
// A drama its creator is changing at this moment is left for the next round, so neither ever waits for the other. What the
// platform holds, itself or by its channel, stays planned too: a lift brings back only what was public before. So does what
// has not passed its check (VD-223).
import type { Pool } from "pg";

/** Up to 10 minutes late still goes out by itself; what is later waits for its creator, who sees RELEASE_MISSED. */
const DUE = "between now() - interval '10 minutes' and now()";
const DRAMAS = `update app.dramas set state = 'published' where id in (
  select d.id from app.dramas d where d.state = 'scheduled' and d.release_at ${DUE} and not d.held
    and not app.ai_asked(d) and app.drama_held(d) is null
    and (app.five_missing(d.id) = '{}'
      or not exists (select from app.episodes e where e.drama_id = d.id and e.number > 5 and e.state = 'published'))
  order by d.release_at limit 100 for update skip locked)`;
// These conditions are those of the triggers guard_release, guard_media, guard_episode, guard_answer and guard_checks, so no row
// stops the batch.
const EPISODES = `update app.episodes set state = 'published' where id in (
  select e.id from app.episodes e join app.dramas d on d.id = e.drama_id
  where e.state = 'scheduled' and e.release_at ${DUE} and not e.held and not d.held
    and not app.ai_asked(d) and app.episode_held(e) is null
    and exists (select from app.media_assets m where m.id = e.media_id and m.state = 'ready')
    and (e.number <= 5 or app.five_missing(d.id) = '{}')
  order by e.release_at, e.drama_id, e.number limit 100 for no key update of d, e skip locked)`;

/** One batch, safe beside other workers. Answers how many went out; more may be due until it answers 0. */
export async function releaseDue(pool: Pool, worker: string): Promise<number> {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query("begin");
    await client.query("select set_config('try.worker_id', $1, true)", [worker]);
    const dramas = await client.query(DRAMAS);
    const episodes = await client.query(EPISODES);
    await client.query("commit");
    return (dramas.rowCount ?? 0) + (episodes.rowCount ?? 0);
  } catch (error) {
    await client.query("rollback").catch(() => {
      broken = true;
    });
    throw error;
  } finally {
    client.release(broken);
  }
}
