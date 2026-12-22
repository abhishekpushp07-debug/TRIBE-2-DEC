// VD-207. The media role of the worker: its own process, so that a hundred videos never delay a quick job. Two lines run
// side by side, because a cover must not wait behind an episode.
import { chmod, mkdir } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { Jobs, type Line, type Tx } from "./jobs.ts";
import { BLANK, onnxJudge } from "./onnx.ts";
import { openings } from "./open.ts";
import { run } from "./pipeline.ts";
export { folderStore } from "./store.ts";
import { sweep } from "./sweep.ts";

type Shop = Parameters<typeof run>[0];
interface Role {
  tx: Tx;
  me: string;
  log: Shop["log"];
  /** The object store; for local work a folder in its place. */
  store: Shop["store"];
  settings: Record<
    "MEDIA_WORK_DIR" | "MEDIA_KEEP_FREE" | "MEDIA_UNCAGED" | "JUDGE_MODEL_PATH",
    string
  >;
  /** One more line of light work inside the same cage; it gives the pause before its next step. */
  beside: () => Promise<number>;
}
const POLL_MS = 500;
const SWEEP_MS = 5 * 60_000;

/** Waits, or returns at once when the worker stops. */
async function rest(ms: number, stop: AbortSignal): Promise<void> {
  try {
    await pause(ms, null, { signal: stop });
  } catch (error) {
    if (!stop.aborted) throw error;
  }
}

/** Runs `work` again and again. A failure is logged and never ends the loop. */
async function loop(
  { log }: Pick<Role, "log">,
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

/** Ends the worker when a tool would run as the worker's own user or with a network, as bad settings do in main.ts. */
async function closed(root: string, log: Shop["log"], allowed: boolean): Promise<void> {
  const shared = await openings(root);
  if (shared.length === 0) return;
  log("media_uncaged", { shared, allowed });
  if (!allowed) process.exit(78);
}

export async function mediaLoops(
  { tx, me, log, settings, store, beside }: Role,
  stop: AbortSignal,
): Promise<void> {
  const root = settings.MEDIA_WORK_DIR;
  await mkdir(root, { recursive: true });
  await chmod(root, 0o711); // the tools run as another user and must reach their own folder
  await closed(root, log, settings.MEDIA_UNCAGED === "1");
  const judge = onnxJudge(settings.JUDGE_MODEL_PATH);
  const jobs = new Jobs(tx, me);
  const keepFree = Number(settings.MEDIA_KEEP_FREE) / 100;
  const shop: Shop = { jobs, store, judge, root, log, keepFree };
  await judge.score(BLANK).catch((error: unknown) => {
    log("media_judge_away", { error: error instanceof Error ? error.message : "error" });
  });
  const line = (name: Line) => async () => {
    const job = await jobs.claim(name);
    if (job) await run(shop, job, stop);
    return job ? 0 : POLL_MS;
  };
  await Promise.all([
    loop({ log }, stop, beside),
    loop({ log }, stop, line("quick")),
    loop({ log }, stop, line("long")),
    loop({ log }, stop, () => sweep({ tx, store, root }).then(() => SWEEP_MS)),
  ]);
}
