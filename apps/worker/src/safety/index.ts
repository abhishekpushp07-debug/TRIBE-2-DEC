// The safety lane's part of the worker (VD phase 7): a short round every ten seconds, the rest once a minute.
import type { Clock } from "@tribe/policy";
import type { Outbox } from "./tx";
import { alertCases, countReports, keepLog, lateFilings, linkLog } from "./alerts";
import { eraseAccounts } from "./erasure";
import { makeExports } from "./export";
import { type Shelf, outsideRound } from "./outside-round";
import { type Remove, eraseSealed } from "./sealed";
import {
  checkHolds,
  closeOld,
  hideUnseen,
  holdUnrated,
  lookAtWords,
  remindRules,
  returnClaims,
  tidy,
} from "./sweeps";

export { eraseSealed } from "./sealed";
export type Log = (msg: string, fields: Record<string, unknown>) => void;

type Size = "short" | "minute" | "hour";
interface Tools {
  log: Log;
  /** Without a store nothing is erased: the rows wait for the day one is configured. */
  remove?: Remove;
  /** The store for the list outside the database. Without it the lines wait. */
  shelf?: Shelf;
  /** How much of it: the ten-second part, the minute's part, or also the rounds that read whole tables. */
  size?: Size;
}
export async function safetyRound(
  outbox: Outbox,
  clock: Clock,
  { log, remove, shelf, size = "hour" }: Tools,
): Promise<void> {
  await hideUnseen(outbox, clock);
  await lookAtWords(outbox);
  await outsideRound(outbox, { log, shelf });
  if (size === "short") return;
  await alertCases(outbox, clock, log);
  await lateFilings(outbox, clock, log);
  await holdUnrated(outbox, log);
  await countReports(outbox);
  await linkLog(outbox);
  await returnClaims(outbox, clock);
  await makeExports(outbox, clock, log);
  await eraseAccounts(outbox, clock, { log, remove });
  if (size === "minute") return;
  await keepLog(outbox);
  await tidy(outbox, clock);
  await checkHolds(outbox, log);
  await closeOld(outbox, clock);
  await remindRules(outbox, clock);
  if (remove !== undefined) await eraseSealed(outbox, clock, remove);
}

function sizeOf(round: number): Size {
  if (round % 360 === 0) return "hour";
  return round % 6 === 0 ? "minute" : "short";
}

/** Starts the rounds; the answer stops them and waits for the running one. A failed round is logged and tried again. */
export function startSafety(outbox: Outbox, clock: Clock, tools: Tools): () => Promise<void> {
  let running: Promise<void> | null = null;
  let rounds = 0;
  const round = (): void => {
    running ??= safetyRound(outbox, clock, { ...tools, size: sizeOf(rounds++) })
      .catch((e: unknown) => {
        tools.log("safety_round_error", { error: e instanceof Error ? e.message : "error" });
      })
      .finally(() => {
        running = null;
      });
  };
  round();
  const timer = setInterval(round, 10_000);
  return async () => {
    clearInterval(timer);
    await running;
  };
}
