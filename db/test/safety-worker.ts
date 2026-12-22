// The safety rounds of the built worker on a clock of their own, for the lane's worker tests.
import { TestClock } from "@tribe/policy";
import { Outbox } from "../../apps/worker/dist/src/outbox.js";
import { safetyRound } from "../../apps/worker/dist/src/safety/index.js";
import { openPurge } from "../../apps/worker/dist/src/watch/edge.js";
import { edgeHandlers } from "../../apps/worker/dist/src/watch/edge-purge.js";
import type { Lab } from "./safety-kit.ts";

type Tools = Partial<Parameters<typeof safetyRound>[2]>;
export interface Shift {
  outbox: Outbox;
  clock: TestClock;
  /** One whole round, with a store or without; returns its log lines. */
  round: (tools?: Tools) => Promise<string[]>;
}
/** A worker whose clock stands `days` from now. */
export function shift(db: Lab, days = 0): Shift {
  const clock = new TestClock(new Date(Date.now() + days * 86_400_000));
  const options = { leaseMs: 30_000, batch: 5, maxAttempts: 1, backoffMs: 1 };
  const outbox = new Outbox(db.workers, clock, "w-shift", {}, options);
  const round = async (tools: Tools = {}): Promise<string[]> => {
    const lines: string[] = [];
    const log = (msg: string, fields: object): number =>
      lines.push(JSON.stringify({ msg, ...fields }));
    await safetyRound(outbox, clock, { log, ...tools });
    return lines;
  };
  return { outbox, clock, round };
}

interface Edge {
  env: Parameters<typeof openPurge>[0];
  store: Parameters<typeof edgeHandlers>[0]["store"];
}
/** The worker's outbox with the real handlers of the edge; each call works off what is queued. */
export function edgeWorker(db: Lab, { env, store }: Edge): () => Promise<void> {
  const handlers = edgeHandlers({ purge: openPurge(env), store, pool: db.workers });
  const options = { leaseMs: 30_000, batch: 20, maxAttempts: 5, backoffMs: 1 };
  const outbox = new Outbox(
    db.workers,
    { now: () => new Date() },
    "w-edge",
    { ...handlers },
    options,
  );
  return async () => {
    for (;;) {
      const jobs = await outbox.claim();
      if (jobs.length === 0) return;
      for (const job of jobs) await outbox.process(job);
    }
  };
}
