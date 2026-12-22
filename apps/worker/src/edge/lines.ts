// VD-304.04: brings the supplier's own block list in line with app.edge_blocks. Only the difference is sent, dramas, packages and
// free addresses first. What the supplier confirmed stands in app.edge_held; a worker that dies in between sends it once more.
import { setTimeout as sleep } from "node:timers/promises";
import type { Pool } from "pg";
import { asWorker } from "../watch/tx";
import { type Change, type HeldList, NAMES_A_CALL } from "./list";

const ME = "edge-list";
/** Bytes that our lines may fill. The supplier stops at 5,000,000, and a full list would take no takedown any more. */
const ROOM = 4_000_000;
const TRIES = 20;

interface Difference {
  Puts: string[];
  Deletes: string[];
  /** Lines of passes that have no room; they would end first. */
  left: number;
}
// A line takes its name, one letter for its value and one that the supplier counts for each. Lines that have ended leave our table
// here. Only when they do not all fit are they put in order: that takes longer than all the rest.
const DIFFERENCE = `
with old as (delete from app.edge_blocks where until <= coalesce($1::timestamptz, now())),
  line as (select kind || ':' || name as name, kind = 'pass' as pass, until from app.edge_blocks where until > coalesce($1::timestamptz, now())),
  too as (select sum(length(name) + 2) > $2 as many from line),
  want as (select name, pass, until, true as fits from line where (select many from too) is not true
    union all select name, pass, until, sum(length(name) + 2) over (order by pass, until desc, name) <= $2 from line where (select many from too)),
  other as (select w.name, w.pass, w.until, h.name as held from (select * from want where fits) w full join app.edge_held h on h.name = w.name where w.name is null or h.name is null)
select array(select name from other where held is null order by pass, until desc limit 1000) as "Puts",
  array(select held from other where name is null limit 1000) as "Deletes", (select count(*)::int from want where not fits) as left`;
const HELD: Record<Change, string> = {
  Puts: "insert into app.edge_held (name) select unnest($1::text[]) on conflict do nothing",
  Deletes: "delete from app.edge_held where name = any ($1)",
};

interface Sending {
  pool: Pool;
  list: HeldList;
  signal?: AbortSignal | undefined;
}
/** One kind of change, 50 names a call. False when somebody else was faster: the rest may be wrong by now. */
async function send(
  { pool, list, signal }: Sending,
  kind: Change,
  names: readonly string[],
): Promise<boolean> {
  for (let at = 0; at < names.length; at += NAMES_A_CALL) {
    signal?.throwIfAborted();
    const some = names.slice(at, at + NAMES_A_CALL);
    if (!(await list.change(kind, some, signal))) return false;
    await asWorker(pool, ME, (c) => c.query(HELD[kind], [some]));
  }
  return true;
}

interface Terms {
  signal?: AbortSignal | undefined;
  /** The moment by which a line has ended; the database's own time when it is not given. */
  at?: Date;
  room?: number;
}
/** Ends when nothing differs any more, and answers how many lines had no room. */
export async function sendLines(
  pool: Pool,
  list: HeldList,
  { signal, at, room = ROOM }: Terms = {},
): Promise<number> {
  const all = { pool, list, signal };
  for (let lost = 0; lost < TRIES;) {
    const { rows } = await asWorker(pool, ME, (c) =>
      c.query<Difference>(DIFFERENCE, [at ?? null, room]),
    );
    const { Puts, Deletes, left } = rows[0] ?? { Puts: [], Deletes: [], left: 0 };
    if (Puts.length + Deletes.length === 0) return left;
    if ((await send(all, "Puts", Puts)) && (await send(all, "Deletes", Deletes))) lost = 0;
    else await sleep(50 * ++lost * Math.random());
  }
  throw new Error("somebody else keeps changing the edge's list");
}

type Log = (name: string, fields: Record<string, unknown>) => void;
/** One line for staff when our check at the edge has lost its list, and one when it has it again (ruling 69). */
export function listWatch(list: HeldList, log: Log): () => Promise<false> {
  let told = false;
  return async () => {
    const away = !(await list.readable());
    if (away !== told) log(away ? "edge_list_unread" : "edge_list_read_again", {});
    told = away;
    return false;
  };
}
