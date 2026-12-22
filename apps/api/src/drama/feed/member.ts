// One signed-in viewer of the feed: his rows, and the places of his own watching.
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import type { Session } from "../../session";

/** One transaction as this account. `limit`: no statement in it runs longer than so many milliseconds. */
export const asMember = <T>(
  me: Session,
  work: (c: PoolClient) => Promise<T>,
  limit = 10_000,
): Promise<T> =>
  withActor(db(), me.ctx, async (c) => {
    await c.query(
      "select set_config('try.viewer_id', $1, true), set_config('statement_timeout', $2, true)",
      [me.accountId, String(limit)],
    );
    return work(c);
  });
