// The worker's purges and proofs for the tests of an order (VD-705.06). The supplier takes each purge and says when it is done.
import { TestClock } from "@tribe/policy";
import { Outbox } from "../../apps/worker/dist/src/outbox.js";
import { proveCases } from "../../apps/worker/dist/src/safety/proof.js";
import { edgeHandlers } from "../../apps/worker/dist/src/watch/edge-purge.js";
import type { Store } from "../../packages/store/dist/src/index.js";
import type { Lab } from "./safety-kit.ts";

/** What a worker does at this moment; `done`: whether the supplier says that nothing is left. */
export type Edge = (now: Date, done: boolean) => Promise<void>;
export const edgeOf =
  ({ workers }: Lab, store: Store): Edge =>
  async (now, done) => {
    const handlers = edgeHandlers({ purge: () => Promise.resolve(done), store, pool: workers });
    const options = { leaseMs: 30_000, batch: 50, maxAttempts: 5, backoffMs: 1 };
    const clock = new TestClock(now);
    const outbox = new Outbox(workers, clock, "w-edge", handlers, options);
    for (const job of await outbox.claim()) await outbox.process(job);
    await proveCases(outbox, clock);
  };
