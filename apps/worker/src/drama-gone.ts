// VD-109.05 (plan 07): a creator deleted a draft. Its rows went in his own transaction; here its open uploads end and its files
// leave the store. An address signed just before works for a quarter of an hour, so the same is done again half an hour later.
import { each, type Store } from "@tribe/store";
import type { Handler } from "./outbox";

const AGAIN = ":again";
/** Masters, sealed packages and public covers (packages/store). */
const PLACES = ["m", "p", "c"];

async function clear(store: Store, drama: string, signal?: AbortSignal): Promise<void> {
  const found = PLACES.map((place) => `${place}/${drama}/`).flatMap((prefix) => [
    store.list(prefix),
    store.openUploads(prefix),
  ]);
  const keys = (await Promise.all(found)).flat().map(({ key }) => key);
  await each([...new Set(keys)], async (key) => {
    signal?.throwIfAborted(); // the next try goes on with what is left
    await store.abandon(key);
  });
}

export const goneHandlers = (store: Store): Record<string, Handler> => ({
  "drama.deleted": {
    persistent: true,
    /** A drama that still has its row keeps its files, whoever wrote the event. */
    reread: async (c, { subject_id }) =>
      (await c.query("select from app.dramas where id = $1", [subject_id])).rowCount === 0,
    remote: async ({ subject_id }, signal) => {
      if (subject_id === null) throw new Error("no drama named");
      await clear(store, subject_id, signal);
    },
    apply: async (c, { topic, op_key, subject_id }) => {
      if (op_key.endsWith(AGAIN)) return;
      await c.query(
        `insert into app.outbox_events (topic, op_key, subject_id, run_after)
         values ($1, $2, $3, now() + interval '30 minutes') on conflict (op_key) do nothing`,
        [topic, op_key + AGAIN, subject_id],
      );
    },
  },
});
