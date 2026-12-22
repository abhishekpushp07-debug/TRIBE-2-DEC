// The doors of 0023 as the worker calls them, and where a file stands afterwards.
import type { Client, Pool } from "pg";
import { asWorker, one, type Seeded } from "./kit.ts";

export const SHA = "a".repeat(64);
export const OTHER = "b".repeat(64);
export interface Stand {
  state: string;
  reason: string | null;
  package: string | null;
  generation: number;
}

/** The first column called "answer" of one worker statement. */
export const answerOf =
  (pool: Pool) =>
  (sql: string, args: unknown[]): Promise<string | undefined> =>
    asWorker(
      pool,
      "w",
    )(async (c) => (await c.query<{ answer: string }>(sql, args)).rows[0]?.answer);

export const settle = (pool: Pool, s: Seeded): Promise<string | undefined> =>
  answerOf(pool)("select app.settle_media($1) as answer", [s.asset]);

/** A person's answer on one exact file. */
export const decide = (
  pool: Pool,
  s: Seeded,
  [verdict, staff, sha256 = SHA]: [string, string, string?],
): Promise<string | undefined> =>
  answerOf(pool)("select app.decide_media($1, $2, $3, $4) as answer", [
    s.asset,
    sha256,
    verdict,
    staff,
  ]);

/** The machine's verdict on one exact file. */
export async function machine(
  admin: Client,
  s: Seeded,
  [verdict, sha256 = SHA]: [string, string?],
): Promise<void> {
  await admin.query(
    `insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst)
     values ($1, $2, $3, 'test', 'p', 0)`,
    [s.asset, sha256, verdict],
  );
}

export const stand = (admin: Client, s: Seeded): Promise<Stand> =>
  one<Stand>(
    admin,
    "select state, reason, package, generation from app.media_assets where id = $1",
    [s.asset],
  );

/** Whether the episode or drama points at the file. */
export async function live(admin: Client, s: Seeded): Promise<boolean> {
  const found = await admin.query(
    `select from app.media_assets m join app.dramas d on d.id = m.drama_id
     left join app.episodes e on e.id = m.episode_id where m.id = $1 and m.id in (e.media_id, d.cover_id, d.trailer_id)`,
    [s.asset],
  );
  return found.rowCount === 1;
}
