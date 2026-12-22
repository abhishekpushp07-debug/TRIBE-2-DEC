// The worker's own loop for the search, by a clock that a test moves on: each job runs when its time has come and not before,
// however slow the machine is.
import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import timers from "node:timers/promises";
import type { Stage } from "./drama.ts";

/** The real one, held before a test puts its clock in its place. */
const sleep = timers.setTimeout;

/** Waits until the worker holds no connection and asks for none: what the clock set off is done. */
async function settled({ worker }: Stage): Promise<void> {
  for (let quiet = 0; quiet < 3;) {
    await sleep(5);
    const isIdle = worker.idleCount === worker.totalCount && worker.waitingCount === 0;
    quiet = isIdle ? quiet + 1 : 0;
  }
}

export interface Loop {
  /** Moves the clock on by this much in one step, and waits for the jobs that came due. */
  readonly pass: (ms: number) => Promise<void>;
  /** The jobs that said something, and what. */
  readonly said: readonly { job: string; fields: Record<string, unknown> }[];
}
/** Starts every job at this moment of the clock. Until the test ends, Date and new timers of this process follow the clock. */
export async function startLoop(t: TestContext, s: Stage, start: Date): Promise<Loop> {
  const { startSearch } = await import("../../apps/worker/dist/src/feed/search-loop.js");
  const clock = t.mock.timers;
  clock.enable({ apis: ["setTimeout", "Date"], now: start });
  const said: { job: string; fields: Record<string, unknown> }[] = [];
  const stop = startSearch({ pool: s.worker, worker: "test-worker" }, (job, fields) => {
    said.push({ job, fields });
  });
  t.after(stop);
  const pass = async (ms: number) => {
    clock.tick(ms);
    await settled(s);
    assert.deepEqual(
      said.filter(({ job }) => job === "search_job_error"),
      [],
    );
  };
  return { pass, said };
}
