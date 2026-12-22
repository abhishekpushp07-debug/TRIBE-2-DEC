// The whole line in one process: a folder as the store, a stand-in judge, and one real file through every step.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Client, Pool } from "pg";
import { Jobs, type Line } from "../../src/media/jobs.ts";
import { run as attempt } from "../../src/media/pipeline.ts";
import { folderStore, type Store } from "../../src/media/store.ts";
import { asWorker, doors, one, seed, type Kind, type Seeded } from "./kit.ts";
import { scratch, standIn } from "./judged.ts";

export { clip, ffmpeg, run, save, standIn } from "./judged.ts";
export { asWorker, one, seed } from "./kit.ts";

type Shop = Parameters<typeof attempt>[0];
export interface Row {
  state: string;
  reason: string | null;
  package: string | null;
  sha256: string | null;
  digest: string | null;
  manifest: Record<string, unknown> | null;
  files: Record<string, [number, string]> | null;
  notes: string[];
  stray: string | null;
  job: string;
  preview: string;
}
/** What db/testdb.mjs offers. */
export interface Databases {
  ensureTemplate: () => Promise<unknown>;
  cloneDb: (tag: string) => Promise<Parameters<typeof doors>[0]>;
  adminClient: (name: string) => Promise<Client>;
}
export interface Bench {
  root: string;
  admin: Client;
  pool: Pool;
  /** The worker's own way into the database. */
  url: string;
  shop: Shop;
  store: Store;
  /** Folder of the store. */
  at: string;
  logs: string[];
  put: (file: string, about?: { kind?: Kind; beside?: Seeded }) => Promise<Seeded>;
  /** Claims the next file of a line and works on it, until `stop` tells the worker to end. */
  next: (line?: Line, over?: Partial<Shop>, stop?: AbortSignal) => Promise<string>;
  row: (s: Seeded) => Promise<Row>;
  /** Every file under one folder of the store. */
  stored: (folder: string) => Promise<string[]>;
}

const ROW = `select m.state, m.reason, m.package, m.sha256, m.digest, m.manifest, m.files, m.notes,
    j.package as stray, j.state as job, j.preview::text as preview
  from app.media_assets m join app.media_jobs j on j.asset_id = m.id and j.generation = m.generation where m.id = $1`;

export async function openShop(tag: string, dbs: Databases): Promise<Bench> {
  const root = await scratch(tag);
  await dbs.ensureTemplate();
  const db = await dbs.cloneDb(`med${tag}`);
  const { admin, pool } = await doors(db, dbs.adminClient);
  const at = join(root, "store");
  const work = join(root, "work");
  await mkdir(at);
  await mkdir(work, { mode: 0o711 });
  const store = folderStore(at);
  const logs: string[] = [];
  const jobs = new Jobs(asWorker(pool, "shop"), "shop");
  const log: Shop["log"] = (msg, facts) => logs.push(JSON.stringify({ msg, ...facts }));
  const ages = { name: "stand-in", young: () => Promise.resolve(false) }; // everybody is grown up
  const shop: Shop = { jobs, store, judge: standIn(), ages, root: work, log, keepFree: 0.01 };
  return {
    root,
    admin,
    pool,
    url: db.urls.app_worker,
    stored: async (folder) => (await store.list(`${folder}/`)).map(({ key }) => key).sort(),
    shop,
    store,
    at,
    logs,
    put: async (file, about = {}) => {
      const s = await seed(admin, { ...about, bytes: await readFile(file) });
      await mkdir(dirname(join(at, s.key)), { recursive: true });
      await writeFile(join(at, s.key), await readFile(file));
      return s;
    },
    next: async (line = "long", over = {}, stop = new AbortController().signal) => {
      const job = await (over.jobs ?? jobs).claim(line);
      if (!job) throw new Error("nothing waits");
      return attempt({ ...shop, ...over }, job, stop);
    },
    row: (s) => one<Row>(admin, ROW, [s.asset]),
  };
}
