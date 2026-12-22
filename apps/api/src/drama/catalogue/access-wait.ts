// VD-117.08 (plan 07): a player that waits on a locked episode asks once, and the answer comes when the episode opens.
import { setTimeout as sleep } from "node:timers/promises";
import type { Request, Response } from "express";
import { state } from "../../http";
import { Refused } from "./reply";

const EVERY_MS = 1_000;
const HOLD_MS = 20_000;
/** Calls that one process holds side by side. One more is answered at once, and its phone asks again later. */
const MOST = 500;
const NUMBER = /^(?:[1-4]?\d{1,2}|500)$/u;
const held = { calls: 0 };

/** The number of the episode whose opening the caller waits for, or null. */
export function awaited(req: Request): number | null {
  const { wait } = req.query;
  if (wait === undefined) return null;
  const number = typeof wait === "string" && NUMBER.test(wait) ? Number(wait) : 0;
  if (number > 0) return number;
  throw new Refused("VALIDATION_FAILED", { issues: [{ path: "wait", code: "invalid" }] });
}

/** Ends when the episode is not locked any more, when the caller has left or when the server stops. */
export async function opening(res: Response, isLocked: () => Promise<boolean>): Promise<void> {
  if (held.calls >= MOST) return;
  const until = performance.now() + HOLD_MS;
  const look = async (): Promise<void> => {
    const goes = !res.destroyed && !state.draining && performance.now() < until;
    if (!goes || !(await isLocked())) return;
    await sleep(EVERY_MS);
    await look();
  };
  held.calls++;
  await look().finally(() => held.calls--);
}
