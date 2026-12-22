// Dramas that wait for their hour, with a public address, for the tests of a release under a crowd.
import { dueDrama } from "./drama-due.ts";
import { type Stage, only } from "./drama.ts";

interface Plan {
  /** How many ready episodes it has. */
  count?: number;
  /** The episodes from this number on go out in `ms`; those before it are due now, and with them the drama. */
  first?: number;
  ms: number;
}
export interface Waiting {
  id: string;
  /** The package of each episode, by number. */
  packs: string[];
  /** When the waiting ones go out, in ms, by the clock of the database. */
  at: number;
}

export async function waiting(s: Stage, { count = 1, first = 1, ms }: Plan): Promise<Waiting> {
  const id = await dueDrama(s, count);
  await s.ready(id);
  await s.seed(
    `insert into app.handles (handle, channel_id)
     select 'h' || translate(left(replace(channel_id::text, '-', ''), 28), '0123456789', 'ghijkmnpqr'), channel_id from app.dramas where id = $1`,
    [id],
  );
  const { published_at: at } = only(
    await s.seed("select now() + $1 * interval '1 ms' as published_at", [ms]),
  );
  await s.seed("update app.episodes set release_at = $2 where drama_id = $1 and number >= $3", [
    id,
    at,
    first,
  ]);
  if (first === 1) await s.seed("update app.dramas set release_at = $2 where id = $1", [id, at]);
  const packs = await s.seed(
    `select m.package as code from app.episodes e join app.media_assets m on m.id = e.media_id
     where e.drama_id = $1 order by e.number`,
    [id],
  );
  return { id, packs: packs.map(({ code }) => code), at: at?.getTime() ?? 0 };
}
/** Back to a draft that nobody saw. */
export async function withdraw(s: Stage, id: string): Promise<void> {
  for (const where of ["episodes set $ where drama_id", "dramas set $ where id"])
    await s.seed(`update app.${where.replace("$", "state = 'draft', release_at = null")} = $1`, [
      id,
    ]);
}
