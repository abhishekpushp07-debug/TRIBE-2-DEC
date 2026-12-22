// The safety lane's part of the worker (VD phase 7): one round a minute.
import type { Clock } from "@tribe/policy";
import type { Outbox } from "../outbox";
import { alertCases } from "./alerts";

export type Log = (msg: string, fields: Record<string, unknown>) => void;

export async function safetyRound(outbox: Outbox, clock: Clock, log: Log): Promise<void> {
  await alertCases(outbox, clock, log);
}

/** Starts the rounds; the answer stops them and waits for the running one. A failed round is logged and tried again. */
export function startSafety(outbox: Outbox, clock: Clock, log: Log): () => Promise<void> {
  let running: Promise<void> | null = null;
  const round = (): void => {
    running ??= safetyRound(outbox, clock, log)
      .catch((e: unknown) => {
        log("safety_round_error", { error: e instanceof Error ? e.message : "error" });
      })
      .finally(() => {
        running = null;
      });
  };
  round();
  const timer = setInterval(round, 60_000);
  return async () => {
    clearInterval(timer);
    await running;
  };
}
