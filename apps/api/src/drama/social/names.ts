// VD-513, VD-514: a name others can read (a playlist, a channel) passes the word filter before it is public.
import type { PoolClient } from "pg";
import { readingOf } from "@tribe/policy";

/** A name that has nowhere to wait fits now, or other words are asked for. No list of its language yet is no fault of it. */
export async function fitName(c: PoolClient, name: string): Promise<boolean> {
  const { rows } = await c.query<{ reason: string | null }>(
    "select app.text_reason($1) as reason",
    [JSON.stringify(readingOf(name))],
  );
  return [null, "LANGUAGE"].includes(rows[0]?.reason ?? null);
}
