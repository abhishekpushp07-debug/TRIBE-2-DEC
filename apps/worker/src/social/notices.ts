// VD-520, VD-521: the entries of the inbox whose time to ring has come. Replies, mentions, hearts and a new sign-in ring when they
// are written (0148); the lane that writes a premiere's reminder, or holds a release, says when in ring_at.
import type { PoolClient } from "pg";
import { type Going, offer } from "./offers";

const due =
  (kinds: "true" | "kind = 'sign_in'") =>
  async (c: PoolClient, now: Date, size: number): Promise<Going | null> => {
    const { rows } = await c.query<{ account_id: string; id: string }>(
      `select account_id, id from app.inbox where ring_at <= $1 and ${kinds} order by ring_at limit $2 for update skip locked`,
      [now, size],
    );
    if (rows.length === 0) return null;
    const people = rows.map((row) => row.account_id);
    return await offer(c, { people, items: rows.map((row) => row.id) }, now);
  };
/** Offers the next entries. Null: none is due. */
export const ringing = due("true");
/** The same for account safety alone, which waits for no limit. */
export const safety = due("kind = 'sign_in'");
