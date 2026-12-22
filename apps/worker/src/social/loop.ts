// The social lane's timed work, beside the outbox loop. Each job has its own rhythm and never overlaps itself.
import { setTimeout as sleep } from "node:timers/promises";
import { foldCounts, recount, recountDue, type Work } from "./counts";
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

/** Starts every job; the returned function stops them and waits for the ones that are running. */
export function startSocial(work: Work, report: Report): () => Promise<void> {
  const stopping = new AbortController();
  const nightly = async () => {
    if (!(await recountDue(work))) return;
    report("counts_repaired", { wrong: await recount(work) });
    report("social_swept", { rows: await sweepSocial(work) });
  };
  const jobs: Timed[] = [
    { ms: 3_000, run: () => foldCounts(work) },
    { ms: 600_000, run: nightly },
  ];
  const running = jobs.map((job) => repeat(job, stopping.signal, report));
  return async () => {
    stopping.abort();
    await Promise.all(running);
  };
}
