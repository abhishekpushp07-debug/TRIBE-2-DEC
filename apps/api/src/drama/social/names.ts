// VD-513, VD-514: a name others can read (a playlist, a channel) passes the word filter before it is public.
import type { PoolClient } from "pg";
import { plain, signOf } from "@tribe/policy";

export async function fitName(c: PoolClient, name: string): Promise<boolean> {
  if (signOf(name) !== null) return false;
  const { rows } = await c.query<{ word: string | null }>(
    "select app.held_word($1, null) as word",
    [plain(name)],
  );
  return rows[0]?.word === null;
}
