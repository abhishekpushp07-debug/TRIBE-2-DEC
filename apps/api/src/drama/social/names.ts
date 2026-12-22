// VD-513, VD-514: a name others can read (a playlist, a channel) passes the word filter before it is public.
import type { PoolClient } from "pg";
import { plain, signOf } from "@tribe/policy";
import { Refused } from "../catalogue/reply";

export async function fitName(c: PoolClient, name: string): Promise<boolean> {
  if (signOf(name) !== null) return false;
  const { rows } = await c.query<{ word: string | null }>(
    "select app.held_word($1, null) as word",
    [plain(name)],
  );
  return rows[0]?.word === null;
}

const FACE = "select state = 'active' and not held as open from app.channels where owner_id = $1";
/** Refuses to show others a playlist with a caught word, or one of a person without a public name (VD-513.06, VD-513.11). */
export async function mayOpen(
  c: PoolClient,
  owner: string,
  { title, description }: { title: string; description: string },
): Promise<void> {
  const fit = (await fitName(c, title)) && (await fitName(c, description));
  if (!fit) throw new Refused("TEXT_REFUSED");
  const { rows } = await c.query<{ open: boolean }>(FACE, [owner]);
  if (!rows[0]) throw new Refused("NAME_NEEDED");
  if (!rows[0].open) throw new Refused("CHANNEL_SUSPENDED");
}
