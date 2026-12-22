// The safety lane's part of the worker (VD phase 7): one round a minute.
import type { Clock } from "@tribe/policy";
import type { Outbox } from "../outbox";
import { alertCases, countReports, keepLog } from "./alerts";
import { type Remove, eraseSealed } from "./sealed";
import { checkHolds, closeOld } from "./sweeps";

export { eraseSealed } from "./sealed";
export type Log = (msg: string, fields: Record<string, unknown>) => void;

interface Tools {
  log: Log;
  /** Without a store nothing is erased: the rows wait for the day one is configured. */
  remove?: Remove;
  /** The rounds that read whole tables: once an hour. */
  long?: boolean;
}
export async function safetyRound(
  outbox: Outbox,
  clock: Clock,
  { log, remove, long = true }: Tools,
): Promise<void> {
  await alertCases(outbox, clock, log);
  await countReports(outbox);
  if (!long) return;
  await keepLog(outbox);
  await checkHolds(outbox, log);
  await closeOld(outbox, clock);
  if (remove !== undefined) await eraseSealed(outbox, clock, remove);
}

/** Starts the rounds; the answer stops them and waits for the running one. A failed round is logged and tried again. */
export function startSafety(outbox: Outbox, clock: Clock, tools: Tools): () => Promise<void> {
  let running: Promise<void> | null = null;
  let rounds = 0;
  const round = (): void => {
    running ??= safetyRound(outbox, clock, { ...tools, long: rounds++ % 60 === 0 })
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
