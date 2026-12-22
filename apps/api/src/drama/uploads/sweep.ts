// VD-205. One round of the maintenance loop: up to 100 dead uploads leave the store. Safe in every API process at once.
import type { Pool } from "pg";
import type { Store } from "@tribe/store";

export function uploadSweep(
  pool: Pool,
  store: Store,
): () => Promise<"applied" | "empty" | "retry"> {
  return async () => {
    const { rows } = await pool.query<{ id: string; object_key: string }>(
      "select id, object_key from app.claim_dead_uploads()",
    );
    if (rows.length === 0) return "empty";
    const removed = await Promise.allSettled(rows.map((row) => store.abandon(row.object_key)));
    const cleared = rows.filter((_, i) => removed[i]?.status === "fulfilled");
    await pool.query("select app.uploads_cleared($1)", [cleared.map((row) => row.id)]);
    // What failed is claimed again 30 minutes later.
    return cleared.length === rows.length ? "applied" : "retry";
  };
}
