// The edge in front of a test's store, with the worker's takedown engine beside it: the real outbox and handlers, stepped by the
// test, on the folder that the picture worker writes to.
import { cp, mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { systemClock } from "@tribe/policy";
import { freePort } from "../../apps/api/dist/test/harness.js";
import { Outbox } from "../../apps/worker/dist/src/outbox.js";
import { openPurge } from "../../apps/worker/dist/src/watch/edge.js";
import { edgeHandlers } from "../../apps/worker/dist/src/watch/edge-purge.js";
import type { Bench } from "../../apps/worker/dist/test/media/shop.js";

export type Settings = Record<string, string>;
export async function edgeSettings(): Promise<Settings> {
  const base = `http://127.0.0.1:${String(await freePort())}`;
  return {
    EDGE_SUPPLIER: "bunny",
    EDGE_BASE_URL: base,
    EDGE_SIGNING_KEY: "a-zone-key-for-tests",
    EDGE_PURGE_URL: base,
    EDGE_PURGE_SECRET: "purge-secret-for-tests",
  };
}
/** Works through everything that waits; the second purge, half a minute later, is left to its time. */
export function takeDowns(bench: Bench, env: Settings): () => Promise<void> {
  const place = async (key: string): Promise<string> => {
    await mkdir(dirname(join(bench.at, key)), { recursive: true });
    return join(bench.at, key);
  };
  const store = {
    list: (folder: string) => bench.store.list(folder),
    remove: (folder: string) => bench.store.remove(folder),
    copy: async (from: string, to: string) => cp(join(bench.at, from), await place(to)),
    putJson: async (key: string, text: string) => writeFile(await place(key), text),
  };
  const handlers = edgeHandlers({ purge: openPurge(env), store, pool: bench.pool });
  const limits = { leaseMs: 30_000, batch: 10, maxAttempts: 5, backoffMs: 50 };
  const outbox = new Outbox(bench.pool, systemClock, "w-edge", handlers, limits);
  return async () => {
    let jobs = await outbox.claim();
    while (jobs.length > 0) {
      for (const job of jobs) await outbox.process(job);
      jobs = await outbox.claim();
    }
  };
}
