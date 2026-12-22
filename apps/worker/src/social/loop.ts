// The social lane's timed work, beside the outbox loop. Each job has its own rhythm and never overlaps itself.
import { setTimeout as sleep } from "node:timers/promises";
import { systemClock } from "@tribe/policy";
import { foldCounts, recount, recountDue, type Work } from "./counts";
import { type Pushing, pushPage } from "./push";
import { sweepSocial } from "./sweep";

interface Timed {
  ms: number;
  run: (signal: AbortSignal) => Promise<unknown>;
}
type Report = (message: string, fields: Record<string, unknown>) => void;

async function repeat(job: Timed, signal: AbortSignal, report: Report): Promise<void> {
  const stopped = () => signal.aborted;
  while (!stopped()) {
    try {
      await sleep(job.ms, null, { signal });
      await job.run(signal);
    } catch (error) {
      if (stopped()) return;
      report("social_job_error", { error: error instanceof Error ? error.message : "error" });
    }
  }
}

/** Page after page while something waits. A stop comes between two pages, so none is cut in half. */
async function pushAll(pushing: Pushing, signal: AbortSignal): Promise<void> {
  let wait = await pushPage(pushing, systemClock.now());
  while (wait !== null) {
    await sleep(wait, null, { signal });
    wait = await pushPage(pushing, systemClock.now());
  }
}

/** Starts every job; the returned function stops them and waits for the ones that are running. No sender, no pushes. */
export function startSocial(
  work: Work,
  report: Report,
  pushes?: Omit<Pushing, "work" | "unread" | "full">,
): () => Promise<void> {
  const stopping = new AbortController();
  const nightly = async (signal: AbortSignal) => {
    if (!(await recountDue(work))) return;
    report("counts_repaired", { wrong: await recount(work) });
    report("social_swept", { rows: await sweepSocial(work, signal) });
  };
  const jobs: Timed[] = [
    { ms: 3_000, run: () => foldCounts(work) },
    { ms: 600_000, run: nightly },
  ];
  const heard = {
    unread: (phones: number) => {
      report("push_unreadable", { phones });
    },
    full: (limit: number) => {
      report("push_daily_limit", { limit });
    },
  };
  if (pushes)
    jobs.push({ ms: 1_000, run: (signal) => pushAll({ ...pushes, ...heard, work }, signal) });
  const running = jobs.map((job) => repeat(job, stopping.signal, report));
  return async () => {
    stopping.abort();
    await Promise.all(running);
  };
}
