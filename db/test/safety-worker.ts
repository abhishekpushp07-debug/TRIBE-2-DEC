// The safety rounds of the built worker on a clock of their own, for the lane's worker tests.
import { TestClock } from "@tribe/policy";
import { Outbox } from "../../apps/worker/dist/src/outbox.js";
import { watchCases } from "../../apps/worker/dist/src/safety/alerts.js";
import { safetyRound } from "../../apps/worker/dist/src/safety/index.js";
import type { Lab } from "./safety-kit.ts";

type Tools = Partial<Parameters<typeof safetyRound>[2]>;
export interface Shift {
  outbox: Outbox;
  clock: TestClock;
  /** The watch over the cases and one whole round, with a store or without; returns their log lines. */
  round: (tools?: Tools) => Promise<string[]>;
}
/** A worker whose clock stands `days` from now. */
export function shift(db: Pick<Lab, "workers">, days = 0): Shift {
  const clock = new TestClock(new Date(Date.now() + days * 86_400_000));
  const options = { leaseMs: 30_000, batch: 5, maxAttempts: 1, backoffMs: 1 };
  const outbox = new Outbox(db.workers, clock, "w-shift", {}, options);
  const round = async (tools: Tools = {}): Promise<string[]> => {
    const lines: string[] = [];
    const log = (msg: string, fields: object): number =>
      lines.push(JSON.stringify({ msg, ...fields }));
    await watchCases(outbox, clock, { log });
    await safetyRound(outbox, clock, { log, ...tools });
    return lines;
  };
  return { outbox, clock, round };
}
