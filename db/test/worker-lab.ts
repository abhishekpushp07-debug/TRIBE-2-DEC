// The real worker process for a takedown: a real S3 client on the store's double, a supplier that notes every purge, and the
// database of the drama tests.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { TestContext } from "node:test";
import { openStore, type Store } from "../../packages/store/dist/src/index.js";
import { front, type Front } from "../../packages/store/dist/test/front.js";
import { atEnd, type Json, links } from "./drama-lab.ts";
import { type EdgeEnv, edgeEnv, FILES } from "./edge-lab.ts";
import { type Running, startWorker } from "./outbox-kit.ts";

export interface WorkerSite {
  door: Front;
  store: Store;
  /** The folders that were purged, in order. */
  purged: string[];
  /** How the supplier answers from now on: a status, or null for never. What comes back makes it well again. */
  answer: (how: () => number | null) => () => void;
  start: (t: TestContext, env?: Record<string, string>) => Running;
  putFiles: (drama: Json) => Promise<void>;
  /** The files of one package. */
  filesOf: (drama: Json, name: string) => Promise<number>;
  /** What the edge would read now, and a wrong list put over it. */
  list: () => Promise<Json>;
  spoil: () => Promise<void>;
}

const LIST = "edge/blocked.json";
type Supplier = Pick<WorkerSite, "purged" | "answer"> & { env: EdgeEnv; close: () => void };
/** Bunny's purge call, which answers when it is done. */
async function openSupplier(): Promise<Supplier> {
  const env = await edgeEnv("bunny");
  const purged: string[] = [];
  const well = (): number | null => 200;
  let how = well;
  const server = createServer((req, res) => {
    const target = new URL(req.url ?? "", env.EDGE_BASE_URL).searchParams.get("url") ?? "";
    const status = how();
    if (status === 200) purged.push(new URL(target).pathname);
    if (status !== null) res.writeHead(status).end();
  });
  const port = Number(new URL(env.EDGE_BASE_URL ?? "").port);
  await new Promise<void>((ok) => server.listen(port, "127.0.0.1", ok));
  const answer: Supplier["answer"] = (next) => {
    how = next;
    return () => {
      how = well;
    };
  };
  const close = () => {
    server.closeAllConnections();
    server.close();
  };
  return { env, purged, answer, close };
}

export async function workerSite(): Promise<WorkerSite> {
  const door = await front();
  const store = openStore(door.env);
  if (!store) throw new Error("no store");
  const folder = await mkdtemp("/tmp/drama-worker-");
  const { env, purged, answer, close } = await openSupplier();
  atEnd(async () => {
    close();
    door.close();
    await rm(folder, { recursive: true });
  });
  const [file, copy] = [`${folder}/file`, `${folder}/blocked.json`];
  await writeFile(file, "x");
  return {
    door,
    store,
    purged,
    answer,
    start: (t, more = {}) => startWorker(t, links.app_worker, { ...env, ...door.env, ...more }),
    putFiles: async (drama) => {
      for (const e of drama.episodes)
        for (const name of FILES)
          await store.put(["p", drama.id, e.package, name].join("/"), file, "video/mp4");
    },
    filesOf: async (drama, name) => (await store.list(["p", drama.id, name, ""].join("/"))).length,
    list: async () => {
      await store.get(LIST, copy);
      return JSON.parse(await readFile(copy, "utf8"));
    },
    spoil: async () => {
      await writeFile(copy, "{}");
      await store.put(LIST, copy, "application/json");
    },
  };
}
