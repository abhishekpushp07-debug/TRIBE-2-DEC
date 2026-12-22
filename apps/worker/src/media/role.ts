// VD-207. The media role of the worker: its own process, so that a hundred videos never delay a quick job. Two lines run
// side by side, because a cover must not wait behind an episode.
import { Jobs, type Line, type Tx } from "./jobs.ts";
import { BLANK, onnxJudge } from "./onnx.ts";
import { openings } from "./open.ts";
import { run } from "./pipeline.ts";
import { fromPackage, reprint, VERSION } from "./reprint.ts";
import { loop, POLL_MS, type Shop, workFolder } from "./shop.ts";
import { folderStore } from "./store.ts";
import { sweep } from "./sweep.ts";

interface Role {
  tx: Tx;
  me: string;
  log: Shop["log"];
  settings: Record<
    "MEDIA_WORK_DIR" | "MEDIA_STORE_DIR" | "MEDIA_KEEP_FREE" | "MEDIA_UNCAGED" | "JUDGE_MODEL_PATH",
    string
  >;
}
const SWEEP_MS = 5 * 60_000;
/** Between two questions whether an older file has no print yet. */
const PRINT_MS = 60_000;

/** Ends the worker when a tool would run as the worker's own user or with a network, as bad settings do in main.ts. */
async function closed(root: string, log: Shop["log"], allowed: boolean): Promise<void> {
  const shared = await openings(root);
  if (shared.length === 0) return;
  log("media_uncaged", { shared, allowed });
  if (!allowed) process.exit(78);
}

export async function mediaLoops(
  { tx, me, log, settings }: Role,
  stop: AbortSignal,
): Promise<void> {
  const root = await workFolder(settings.MEDIA_WORK_DIR);
  await closed(root, log, settings.MEDIA_UNCAGED === "1");
  const store = folderStore(settings.MEDIA_STORE_DIR);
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
  const older = { tx, version: VERSION, print: fromPackage(shop, me) };
  await Promise.all([
    loop({ log }, stop, line("quick")),
    loop({ log }, stop, line("long")),
    loop({ log }, stop, async () => ((await reprint(older)) ? 0 : PRINT_MS)),
    loop({ log }, stop, () => sweep({ tx, store, root }).then(() => SWEEP_MS)),
  ]);
}
