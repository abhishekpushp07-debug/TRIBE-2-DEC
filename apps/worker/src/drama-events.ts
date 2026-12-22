// VD-104, VD-109, VD-205 (plan 07): the events of the catalogue.
import { each, type Store } from "@tribe/store";
import type { Handler } from "./outbox";

/** All that the store has of one drama. A try that was cut off is no loss: the next one finds the rest. */
async function empty(store: Store, drama: string, signal?: AbortSignal): Promise<void> {
  const masters = `m/${drama}/`;
  const open = await Promise.all([store.list(masters), store.openUploads(masters)]);
  await store.abandonAll([...new Set(open.flat().map(({ key }) => key))]);
  const made = await Promise.all([store.list(`p/${drama}/`), store.list(`c/${drama}/`)]);
  const folders = new Set(made.flat().map(({ key }) => key.split("/").slice(0, 3).join("/")));
  await each([...folders], async (folder) => {
    signal?.throwIfAborted();
    await store.remove(`${folder}/`);
  });
}

export const dramaHandlers = (store: Store | null): Record<string, Handler> => ({
  // The edge keeps no page longer than 30 s, so a page that changed needs nothing more; where the edge supplier can forget one
  // address at once, that call belongs here (`remote`, see outbox.ts).
  "page.changed": { apply: () => Promise.resolve() },
  // Only a draft can be deleted, so no edge ever had a file of it. Without a store there never was one.
  "drama.deleted": {
    persistent: true,
    remote: async ({ subject_id }, signal) => {
      if (store && subject_id !== null) await empty(store, subject_id, signal);
    },
    apply: () => Promise.resolve(),
  },
});
