// VD-623 builds the team and its rights; until it is joined, 0049 answers for the owner alone.
import type { PoolClient } from "pg";

/** May the caller of this transaction do `wanted` on this channel? The database answers, in its one function. */
export async function mayStudio(c: PoolClient, channel: string, wanted: string): Promise<boolean> {
  const { rows } = await c.query<{ may: boolean }>("select app.may_studio($1, $2) as may", [
    channel,
    wanted,
  ]);
  return rows[0]?.may === true;
}
