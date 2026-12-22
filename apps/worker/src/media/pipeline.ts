// One attempt at one file, from the claim to its end. Whatever goes wrong ends in one of a few ways, and none of them
// leaves a file live, a tool running or a folder behind.
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { jobFolder } from "./cage.ts";
import { keepLease, Lost, NoRoom, Refused, type Job } from "./jobs.ts";
import { makeCover } from "./picture.ts";
import type { Shop } from "./shop.ts";
import { Task } from "./task.ts";
import { makeVideo } from "./video.ts";

function noRoom(error: unknown): boolean {
  if (error instanceof NoRoom) return true;
  return error instanceof Error && "code" in error && error.code === "ENOSPC";
}

/** Ends an attempt that did not finish: the file's own fault, a lost job, a stop, a full disk, or our fault. */
async function giveUp(task: Task, error: unknown, stop: AbortSignal): Promise<string> {
  const { job, shop, signal } = task;
  await task.forget();
  if (error instanceof Lost || (signal.aborted && !stop.aborted)) return "lost";
  if (stop.aborted) {
    await shop.jobs.release(job);
    return "given back";
  }
  if (error instanceof Refused) {
    await shop.jobs.refuse(job, error.reason, error.notes);
    return "refused";
  }
  if (noRoom(error)) {
    await shop.jobs.release(job, 45 + 30 * Math.random());
    return "waits for disk";
  }
  const why = error instanceof Error ? `${error.name} ${error.message}` : "error";
  await shop.jobs.fail(job, why.replaceAll(task.dir, "."));
  return "again";
}

/** The folder is gone before the job is let go: a job given back keeps its attempt number, and the next worker on this
 * machine makes a folder of the same name. */
async function inFolder(task: Task): Promise<string> {
  try {
    await jobFolder(task.dir);
    return await (task.job.asset.kind === "cover" ? makeCover : makeVideo)(task);
  } finally {
    await rm(task.dir, { recursive: true, force: true });
  }
}

export async function run(shop: Shop, job: Job, stop: AbortSignal): Promise<string> {
  const lease = keepLease(shop.jobs, job);
  const signal = AbortSignal.any([lease.signal, stop]);
  const dir = join(shop.root, `${job.id}-${job.attempt}`);
  const task = new Task(shop, job, { dir, signal, report: lease.report });
  let result: string;
  try {
    result = await inFolder(task);
  } catch (error) {
    result = await giveUp(task, error, stop);
  } finally {
    lease.stop();
  }
  shop.log("media_job", { job: job.id, attempt: job.attempt, kind: job.asset.kind, result });
  return result;
}
