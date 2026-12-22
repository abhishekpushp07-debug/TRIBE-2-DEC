// The search's timed work, beside the other loops of the worker. Each job has its own rhythm and never overlaps itself; the
// same job in two workers writes the same rows, one after the other.
import { setTimeout as sleep } from "node:timers/promises";
import { systemClock } from "@tribe/policy";
import { SETTLE_MS, fillMissing, rewriteLater } from "./search-keys";
import { endSearches } from "./search-own";
import { countWatched } from "./search-watched";
import { type Extent, NEWS, buildWords, turnMarks } from "./trending-words";
import type { Desk } from "./tx";

type Report = (message: string, fields: Record<string, unknown>) => void;
interface Job {
  readonly name: string;
  /** Before the first run, and between the end of one and the start of the next. */
  readonly first: number;
  readonly every: number;
  readonly run: (signal: AbortSignal) => Promise<number>;
}
const HOUR = 3_600_000;

async function repeat(job: Job, signal: AbortSignal, report: Report): Promise<void> {
  const stopped = () => signal.aborted;
  let pause = job.first;
  while (!stopped()) {
    try {
      await sleep(pause, null, { signal });
      pause = job.every;
      const done = await job.run(signal);
      if (done > 0) report(job.name, { rows: done });
    } catch (error) {
      if (stopped()) return;
      report("search_job_error", {
        job: job.name,
        error: error instanceof Error ? error.message : "error",
      });
    }
  }
}

const MINUTE = 60_000;
/** The first run counts the whole week and reads every title, in case the worker was away; the later ones only what is new. */
function wordsAgain(desk: Desk): () => Promise<number> {
  let extent: Extent | undefined;
  return async () => {
    const now = systemClock.now();
    const written = await buildWords(desk, now, extent);
    extent = NEWS;
    await turnMarks(desk, now);
    return written;
  };
}

/** Starts every job; the returned function stops them and waits for the ones that are running. */
export function startSearch(desk: Desk, report: Report): () => Promise<void> {
  const stopping = new AbortController();
  const jobs: readonly Job[] = [
    {
      name: "search_filled",
      first: 1_000,
      every: 24 * HOUR,
      run: (signal) => fillMissing(desk, { signal }),
    },
    { name: "search_rewritten", first: 1_000, every: 4 * SETTLE_MS, run: rewriteLater(desk) },
    {
      name: "search_watched",
      first: 60_000,
      every: HOUR,
      run: () => countWatched(desk, systemClock.now()),
    },
    // Suggestions and trending words are never older than ten minutes, with the time the work itself takes.
    { name: "search_words", first: 5_000, every: 5 * MINUTE, run: wordsAgain(desk) },
    {
      name: "searches_ended",
      first: 2 * MINUTE,
      every: 12 * HOUR,
      run: () => endSearches(desk, systemClock.now()),
    },
  ];
  const running = jobs.map((job) => repeat(job, stopping.signal, report));
  return async () => {
    stopping.abort();
    await Promise.all(running);
  };
}
