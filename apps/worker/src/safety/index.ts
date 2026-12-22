// The safety lane's part of the worker (VD phase 7): one round a minute.
import type { Clock } from "@tribe/policy";
import type { Outbox } from "../outbox";
import { alertCases, countReports, keepLog } from "./alerts";
import { type Remove, eraseSealed } from "./sealed";

export { eraseSealed } from "./sealed";
export type Log = (msg: string, fields: Record<string, unknown>) => void;

/** Without a store (`remove`) nothing is erased: the rows wait for the day one is configured. */
export async function safetyRound(
  outbox: Outbox,
  clock: Clock,
  { log, remove }: { log: Log; remove?: Remove },
): Promise<void> {
  await alertCases(outbox, clock, log);
  await countReports(outbox);
  await keepLog(outbox);
  if (remove !== undefined) await eraseSealed(outbox, clock, remove);
}

/** Starts the rounds; the answer stops them and waits for the running one. A failed round is logged and tried again. */
export function startSafety(
  outbox: Outbox,
  clock: Clock,
  tools: { log: Log; remove?: Remove },
): () => Promise<void> {
  let running: Promise<void> | null = null;
  const round = (): void => {
    running ??= safetyRound(outbox, clock, tools)
      .catch((e: unknown) => {
        tools.log("safety_round_error", { error: e instanceof Error ? e.message : "error" });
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
