// The safety lane's part of the worker (VD phase 7): a short round every ten seconds, the rest once a minute. The cases near
// their time have a loop of their own, so no long round and no slow store makes an alert late.
import type { Clock } from "@tribe/policy";
import type { Outbox } from "./tx";
import { alertAppeals, countReports, keepLog, linkLog, type Watch, watchCases } from "./alerts";
import { eraseAccounts } from "./erasure";
import { makeExports } from "./export";
import { type Shelf, outsideRound } from "./outside-round";
import { type Remove, eraseSealed } from "./sealed";
import {
  checkHolds,
  closeOld,
  hideUnseen,
  holdTwins,
  remindRules,
  returnClaims,
  tidy,
} from "./sweeps";

export { eraseSealed } from "./sealed";
export type Log = (msg: string, fields: Record<string, unknown>) => void;

type Size = "short" | "minute" | "hour";
interface Tools extends Watch {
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
  await holdTwins(outbox, clock);
  await outsideRound(outbox, { log, shelf });
  if (size === "short") return;
  await alertAppeals(outbox, clock, log);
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

/** The same work every ten seconds, never beside itself. A failed round is logged and tried again. */
function repeat(log: Log, error: string, work: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  const round = (): void => {
    running ??= work()
      .catch((e: unknown) => {
        log(error, { error: e instanceof Error ? e.message : "error" });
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
/** Starts both loops; the answer stops them and waits for what is running. */
export function startSafety(outbox: Outbox, clock: Clock, tools: Tools): () => Promise<void> {
  let rounds = 0;
  const stops = [
    repeat(tools.log, "safety_watch_error", () => watchCases(outbox, clock, tools)),
    repeat(tools.log, "safety_round_error", () =>
      safetyRound(outbox, clock, { ...tools, size: sizeOf(rounds++) }),
    ),
  ];
  return async () => {
    await Promise.all(stops.map((stop) => stop()));
  };
}
