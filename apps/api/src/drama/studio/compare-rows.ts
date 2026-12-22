// What the comparison and the usual range read (0260). Titles come under row security, numbers through the doors of 0260.
import type { Compared } from "@tribe/validators";
import type { PoolClient } from "pg";
import { Refused } from "../catalogue/reply";
import type { Counts, Numbers, Span, Thing } from "./compare-lines";
import { mayStudio } from "./rights";

export interface Row {
  id: string;
  channel_id: string;
  title: string;
  drama: string;
  number: number | null;
  published_at: Date | null;
}
export const EPISODES =
  "select e.id, d.channel_id, e.title, d.title as drama, e.number, e.published_at from app.episodes e join app.dramas d on d.id = e.drama_id";
const THINGS = {
  dramas:
    "select id, channel_id, title, title as drama, null::integer as number, published_at from app.dramas where id = any ($1)",
  episodes: `${EPISODES} where e.id = any ($1)`,
};

/** These rows in one channel whose numbers the caller may see; anything else is unknown to him, without a word about which. */
export async function mine(c: PoolClient, rows: readonly Row[]): Promise<string> {
  const [channel, other] = new Set(rows.map((row) => row.channel_id));
  if (channel === undefined || other !== undefined || !(await mayStudio(c, channel, "numbers")))
    throw new Refused("NOT_FOUND");
  return channel;
}

export function byId<T extends { id: string }>(rows: readonly T[]): ReadonlyMap<string, T[]> {
  const out = new Map<string, T[]>();
  for (const row of rows) out.set(row.id, [...(out.get(row.id) ?? []), row]);
  return out;
}

/** When these could not be watched, and the moment up to which everything is counted. */
export async function closedTimes(
  c: PoolClient,
  channel: string,
  ids: readonly string[],
): Promise<{ closed: ReadonlyMap<string, Span[]>; countedTo: Date }> {
  const { rows } = await c.query<Span & { id: string }>(
    `select subject_id as id, extract(epoch from closed_at)::float8 * 1000 as "from", coalesce(extract(epoch from opened_at)::float8 * 1000, 'infinity') as "to"
       from app.studio_closed($1, $2)`,
    [channel, ids],
  );
  const counted = await c.query<{ at: Date }>("select app.counted_to() as at");
  return {
    closed: byId(rows),
    countedTo: counted.rows[0]?.at ?? new Date(0),
  };
}

const DAYS = `select subject_id || ' ' || day - $3::date + 1 as key, starts::float8, views::float8, played_ms::float8, finishes::float8, 0 as people
  from app.studio_days($1, $2, $3::date, $3::date + $4::integer - 1)`;
const AGES = `select subject_id || ' ' || case $3 when 'hour' then hour else hour / 24 end + 1 as key,
    sum(starts)::float8 as starts, sum(views)::float8 as views, sum(played_ms)::float8 as played_ms, sum(finishes)::float8 as finishes, sum(people)::float8 as people
  from app.studio_ages($1, $2) where hour < $4::integer * case $3 when 'hour' then 1 else 24 end group by 1`;

export async function read(c: PoolClient, asked: Compared): Promise<Numbers & { things: Thing[] }> {
  const { ids, kind, from, unit, units } = asked;
  const { rows } = await c.query<Row>(THINGS[kind], [ids]);
  if (rows.length < ids.length) throw new Refused("NOT_FOUND");
  const channel = await mine(c, rows);
  const { closed, countedTo } = await closedTimes(c, channel, ids);
  const counts = await c.query<Counts & { key: string }>(from === null ? AGES : DAYS, [
    channel,
    ids,
    from ?? unit,
    units,
  ]);
  const things = new Map(rows.map((row) => [row.id, row]));
  return {
    things: ids.flatMap((id) => {
      const row = things.get(id);
      if (!row) return [];
      const { title, drama, number, published_at } = row;
      const released = published_at?.getTime() ?? Infinity;
      return [{ id, title, drama, number, released, closed: closed.get(id) ?? [] }];
    }),
    counts: new Map(counts.rows.map(({ key, ...row }) => [key, row])),
    countedTo: countedTo.getTime(),
  };
}
