// VD-913.10: what this database cannot see by itself stands on the live page's time line too: a release, a setting at the host, an
// alert of another service. The command that does it writes the mark; everything else is marked by the database as it happens.
import type { Pool } from "pg";
import { asWorker } from "./tx";

export interface Mark {
  readonly kind: string;
  readonly what: string;
  readonly who: string;
}
/** The table refuses a kind it does not know and an empty word. */
export function mark(pool: Pool, { kind, what, who }: Mark): Promise<void> {
  return asWorker(pool, "ops-cli", async (c) => {
    const sql = "insert into app.live_marks (kind, what, who) values ($1, $2, $3)";
    await c.query(sql, [kind, what, who]);
  });
}
