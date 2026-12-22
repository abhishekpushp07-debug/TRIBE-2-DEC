// The built API, the strict store and a real media worker on one database, for tests of files that go all the way.
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { scratch } from "../../apps/worker/dist/test/media/files.js";
import { openStore, type Store } from "../../packages/store/dist/src/index.js";
import { front } from "../../packages/store/dist/test/front.js";
import { type Served, served } from "./safety-api.ts";

export interface Stand extends Served {
  store: Store;
  /** A folder of the test's own. */
  root: string;
  /** What the worker has said until now. */
  told: { text: string };
}
/** Call it at the top of the test file, and `close` in an after hook. */
export async function mediaStand(tag: string): Promise<Stand> {
  const door = await front();
  const [root, world] = [await scratch(tag), await served(tag, { ...door.env })];
  const store = openStore(door.env);
  if (store === null) throw new Error("the store has no settings");
  const work = `${root}/work`;
  await mkdir(work, { mode: 0o711 });
  const main = new URL("../../apps/worker/dist/src/main.js", import.meta.url).pathname;
  const worker = spawn(process.execPath, [main], {
    env: {
      PATH: process.env.PATH,
      DATABASE_URL: world.db.urls.app_worker,
      WORKER_ID: `w-${tag}`,
      WORKER_ROLE: "media",
      MEDIA_WORK_DIR: work,
      MEDIA_STORE_DIR: `${root}/masters`,
      MEDIA_UNCAGED: process.getuid?.() === 0 ? "" : "1",
      ...door.env,
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const told = { text: "" };
  worker.stdout.setEncoding("utf8").on("data", (part: string) => {
    told.text += part;
  });
  const close = async (): Promise<void> => {
    worker.kill("SIGKILL");
    await world.close();
    door.close();
  };
  return { ...world, store, root, told, close };
}
