// VD-220: a video that was replaced can come back for seven days. Then its files leave the store and the edge, unless a case or
// a legal hold needs them: those move to an address that nobody knows, and go when nothing needs them any more. The database
// writes the order for the store and the edge itself (0024), so a file is never gone in one place alone.
import type { Pool } from "pg";
import { asWorker } from "./watch/tx";

const BATCH = 100;
/** A report may come after the switch and mean the video before it, so an open case on the episode keeps them all. */
const NEEDED = `app.kept_by_law(m.owner_id, m.drama_id, m.episode_id) or exists (select from app.cases c where c.state <> 'closed'
  and (c.target_kind, c.target_id) in (('episode', m.episode_id), ('drama', m.drama_id), ('channel', d.channel_id), ('account', m.owner_id)))`;
// The lock on the episode comes first, as in every change of its video; one that changes at this moment waits for the next round.
const RETIRE = `with old as (
    select m.id, m.generation, m.package, m.state = 'ready' as open, k.needed
      from app.media_assets m join app.episodes e on e.id = m.episode_id join app.dramas d on d.id = m.drama_id
      cross join lateral (select ${NEEDED} as needed) k
     where m.replaced_at < now() - interval '7 days' and m.package is not null and (m.state = 'ready' or not k.needed)
     order by m.replaced_at limit ${BATCH} for no key update of e, m skip locked),
  sealed as (
    update app.media_jobs j set package = old.package from old where not old.open and j.asset_id = old.id and j.generation = old.generation)
  update app.media_assets m set state = case when old.needed then 'rejected' else 'expired' end, reason = 'REPLACED', updated_at = now(),
      package = case when old.needed then m.package end, digest = case when old.needed then m.digest end,
      manifest = case when old.needed then m.manifest end, files = case when old.needed then m.files end
    from old where m.id = old.id`;

/** One batch, safe beside other workers. Answers how many went; more may be due until it answers 0. */
export const retireReplaced = (pool: Pool, worker: string): Promise<number> =>
  asWorker(pool, worker, async (c) => (await c.query(RETIRE)).rowCount ?? 0);
