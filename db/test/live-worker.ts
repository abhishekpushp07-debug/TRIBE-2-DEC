// The worker's steps for the live page, taken by hand (VD-913).
import { measure } from "../../apps/worker/dist/src/watch/live.js";
import { tellOutside } from "../../apps/worker/dist/src/watch/live-out.js";
import { splitMinute } from "../../apps/worker/dist/src/watch/live-splits.js";
import { intoLastMinute, WATCHER_KEY } from "./live-lab.ts";
import type { Lab } from "./safety-kit.ts";

/** The size of the database's disk in these labs. */
const ROOM_GB = 2;
export interface Steps {
  /** The nine figures of the minute that ends now; the picture then goes to the watcher, when there is one. */
  step: () => Promise<void>;
  /** All records stand in the last closed minute, and it is split. */
  split: () => Promise<void>;
}
export function workerByHand(db: Lab, watcher: string): Steps {
  const log = (line: string) => {
    throw new Error(line);
  };
  const keeper = { pool: db.workers, worker: "test-worker", log };
  return {
    step: async () => {
      const [row] = await db.admin("select now()::text as cut");
      await measure(keeper, String(row?.cut), ROOM_GB);
      if (watcher !== "") await tellOutside(keeper, { url: watcher, key: WATCHER_KEY });
    },
    split: async () => {
      await intoLastMinute(db);
      if (!(await splitMinute(keeper))) throw new Error("this minute was split before");
    },
  };
}
