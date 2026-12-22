// The drama that a call in the Studio is about, for a member of its channel's team who has the right for the act.
import type { PoolClient } from "pg";
import { Refused } from "../catalogue/reply";
import { mayStudio } from "./rights";

type Wanted = "sell" | "codes";
interface Held {
  channel: string;
  state: string;
  stopped: boolean;
}
const DRAMA = `select d.channel_id as channel, d.state,
    not exists (select from app.channels c where c.id = d.channel_id and c.state = 'active') as stopped
  from app.dramas d where d.id = $1`;

async function allowed(c: PoolClient, drama: Held | undefined, wanted: Wanted): Promise<Held> {
  // Outside the team the drama does not exist, whether it is public or not.
  if (!drama || !(await mayStudio(c, drama.channel, "read"))) throw new Refused("NOT_FOUND");
  if (!(await mayStudio(c, drama.channel, wanted))) throw new Refused("FORBIDDEN");
  return drama;
}
export async function toRead(c: PoolClient, id: string, wanted: Wanted): Promise<void> {
  await allowed(c, (await c.query<Held>(DRAMA, [id])).rows[0], wanted);
}
/** Locked until the transaction ends: everything the team does to one drama happens in turn. */
export async function toChange(c: PoolClient, id: string, wanted: Wanted): Promise<void> {
  const found = await c.query<Held>(`${DRAMA} for no key update`, [id]);
  const drama = await allowed(c, found.rows[0], wanted);
  if (drama.stopped) throw new Refused("CHANNEL_SUSPENDED");
  if (drama.state === "removed") throw new Refused("REMOVED_BY_PLATFORM");
}
