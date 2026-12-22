// VD-417.02, VD-413.05, VD-413.11 (plan 07): the numbers search sorts by. "Most watched" counts who kept watching, so many
// starts with few finishes weigh little: finishes times the share of starts that were finished, over 30 days. Among dramas
// that match alike the best match goes by the feed's own score (VD-420), 0 for a drama nobody watches.
import { setTimeout as sleep } from "node:timers/promises";
import { type Desk, inWorker } from "./tx";

const PAGE = 500;
const PAUSE_MS = 5;
const FIRST = "00000000-0000-0000-0000-000000000000";

const DRAMAS = `
  with page as (select s.drama_id from app.search_dramas s where s.drama_id > $1 order by s.drama_id limit ${PAGE}),
  seen as (select p.drama_id, coalesce(sum(d.starts), 0) as starts, coalesce(sum(least(d.finishes, d.starts)), 0) as kept
    from page p left join app.episode_days d on d.drama_id = p.drama_id and d.day > $2::date - 30 group by p.drama_id),
  told as (select s.drama_id, coalesce(1000000 * r.score, 0)::bigint as quality,
    (1000 * s.kept * s.kept / greatest(s.starts, 1))::bigint as watched from seen s left join app.rank_inputs r on r.drama_id = s.drama_id),
  written as (update app.search_dramas s set quality = t.quality, watched = t.watched from told t
    where s.drama_id = t.drama_id and (s.quality, s.watched) is distinct from (t.quality, t.watched) returning s.drama_id)
  select (select count(*)::int from written) as written, (select drama_id from page order by drama_id desc limit 1) as last`;
const CHANNELS = `
  with page as (select s.channel_id from app.search_channels s where s.channel_id > $1 order by s.channel_id limit ${PAGE}),
  told as (select p.channel_id, coalesce(sum(s.watched), 0)::bigint as watched from page p
    left join app.dramas d on d.channel_id = p.channel_id left join app.search_dramas s on s.drama_id = d.id group by p.channel_id),
  written as (update app.search_channels s set watched = t.watched from told t
    where s.channel_id = t.channel_id and s.watched <> t.watched returning s.channel_id)
  select (select count(*)::int from written) as written, (select channel_id from page order by channel_id desc limit 1) as last`;

interface Page {
  written: number;
  last: string | null;
}
async function pageAfter(desk: Desk, sql: string, values: readonly unknown[]): Promise<Page> {
  const found = await inWorker(desk, (client) => client.query<Page>(sql, [...values]));
  return found.rows[0] ?? { written: 0, last: null };
}
async function through(desk: Desk, sql: string, more: readonly unknown[]): Promise<number> {
  let written = 0;
  let after = FIRST;
  while (after !== "") {
    const page = await pageAfter(desk, sql, [after, ...more]);
    written += page.written;
    after = page.last ?? "";
    await sleep(PAUSE_MS);
  }
  return written;
}

/** Goes once through all rows and writes the numbers that changed; answers how many. */
export async function countWatched(desk: Desk, now: Date): Promise<number> {
  const dramas = await through(desk, DRAMAS, [now]);
  return dramas + (await through(desk, CHANNELS, []));
}
