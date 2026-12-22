// What a media worker has at hand for every job, and how each of its lines runs.
import { chmod, mkdir } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import type { Jobs } from "./jobs.ts";
import type { Judge } from "./judge.ts";
import type { Keep } from "./room.ts";
import type { Store } from "./store.ts";

export interface Shop extends Keep {
  jobs: Jobs;
  store: Store;
  judge: Judge;
  /** Holds one folder for every attempt that runs on this machine. */
  root: string;
  log: (msg: string, facts?: Record<string, unknown>) => void;
}

/** Makes the folder of all attempts. The tools run as another user and must reach their own folder in it. */
export async function workFolder(root: string): Promise<string> {
  await mkdir(root, { recursive: true });
  await chmod(root, 0o711);
  return root;
}

/** Between two questions for work. */
export const POLL_MS = 500;
/** Waits, or returns at once when the worker stops. */
async function rest(ms: number, stop: AbortSignal): Promise<void> {
  try {
    await pause(ms, null, { signal: stop });
  } catch (error) {
    if (!stop.aborted) throw error;
  }
}
/** Runs `work` again and again; it answers how long to wait. A failure is logged and never ends the loop. */
export async function loop(
  { log }: Pick<Shop, "log">,
  stop: AbortSignal,
  work: () => Promise<number>,
): Promise<void> {
  while (!stop.aborted) {
    let wait = POLL_MS;
    try {
      wait = await work();
    } catch (error) {
      log("media_error", { error: error instanceof Error ? error.name : "error" });
    }
    if (wait > 0) await rest(wait, stop);
  }
}
