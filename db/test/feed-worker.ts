// The worker's part of a takedown beside a test's own API, and the store they share: its block list tells the API and the video
// edge the same.
import { systemClock } from "@tribe/policy";
import type { Pool } from "pg";
import { Outbox } from "../../apps/worker/dist/src/outbox.js";
import { edgeHandlers } from "../../apps/worker/dist/src/watch/edge-purge.js";
import { openPurge } from "../../apps/worker/dist/src/watch/edge.js";
import { openStore, type Store } from "../../packages/store/dist/src/index.js";
import { front } from "../../packages/store/dist/test/front.js";
import { type EdgeEnv, store as files } from "./edge-lab.ts";

export interface Shelf {
  /** The settings of the store, as the programs read them. */
  env: Record<string, string>;
  close: () => void;
  /** What a removal by hand needs, and what the worker's handlers need: the files themselves lie in the folder. */
  outside: Pick<Store, "get" | "list" | "putJson">;
  packages: Omit<typeof files, "putJson"> & Pick<Store, "putJson">;
}
/** The double of the video edge reads its list from the folder of the files, so the store and the folder both get each one. */
export async function openShelf(): Promise<Shelf> {
  const door = await front();
  const store = openStore(door.env);
  if (!store) throw new Error("no store");
  const putJson = async (key: string, text: string, seconds: number) => {
    await store.putJson(key, text, seconds);
    await files.putJson(key, text);
  };
  const get = (key: string, file: string) => store.get(key, file);
  const list = (prefix: string) => store.list(prefix);
  return {
    env: door.env,
    close: door.close,
    outside: { putJson, get, list },
    packages: { ...files, putJson },
  };
}

/** Takes down what the database says, until it is stopped. */
export function takedowns(pool: Pool, edge: EdgeEnv, shelf: Shelf): () => Promise<void> {
  const handlers = edgeHandlers({ purge: openPurge(edge), store: shelf.packages, pool });
  const limits = { leaseMs: 30_000, batch: 1, maxAttempts: 5, backoffMs: 100 };
  const stop = new AbortController();
  const outbox = new Outbox(pool, systemClock, "w-edge", handlers, limits);
  const said: string[] = [];
  const done = outbox.run(stop.signal, 100, (msg) => said.push(msg));
  return () => {
    stop.abort();
    return done;
  };
}
