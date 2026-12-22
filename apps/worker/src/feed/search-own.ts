// VD-418.07, VD-418.09 (plan 07): what ends a member's own searches: the age he chose, and the end of his account.
import type { PoolClient } from "pg";
import { type Desk, inWorker } from "./tx";

const OLD = `delete from app.searches s using app.search_settings t
  where t.months is not null and s.account_id = t.account_id and s.word is not null and s.at < $1::timestamptz - make_interval(months => t.months)`;
/** A removed word leaves its sign for 8 days, longer than a search may be late (0044). */
const REMOVED =
  "delete from app.searches where word is null and at < $1::timestamptz - interval '8 days'";

/** Erases what is older than its member chose; answers how many. */
export function endSearches(desk: Desk, now: Date): Promise<number> {
  return inWorker(desk, async (client) => {
    await client.query(REMOVED, [now]);
    return (await client.query(OLD, [now])).rowCount ?? 0;
  });
}

type Nullable<T> = T | null;
export interface Exported {
  readonly paused: boolean;
  readonly months: Nullable<number>;
  readonly searches: readonly { word: string; at: string }[];
}
/** For the file a member may ask for: everything the search holds about him that he can read. */
export async function exportSearches(client: PoolClient, account: string): Promise<Exported> {
  const { rows } = await client.query<Exported>(
    `select coalesce(upper_inf(t.away), false) as paused, t.months, (select coalesce(json_agg(json_build_object('word', s.word, 'at', s.at) order by s.at desc), '[]')
       from app.searches s where s.account_id = me.id and s.word is not null) as searches
     from (select $1::uuid as id) me left join app.search_settings t on t.account_id = me.id`,
    [account],
  );
  return rows[0] ?? { paused: false, months: null, searches: [] };
}
/** For the erasure of an account: its searches, its settings and its marks. */
export async function forgetSearches(client: PoolClient, account: string): Promise<void> {
  await client.query("select app.forget_searches($1)", [account]);
}
