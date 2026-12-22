// VD-723.11. A bot that was refused asks again at once, thousands of times a second. Its last refusals stay in this process for
// a few seconds and answer it without a question to the database. The limit itself is counted there (app.velocity), for all.
import { createHash } from "node:crypto";
import type { Request } from "express";
import { systemClock } from "@tribe/policy";

const LONGEST_MS = 10_000;

export class Refusals {
  readonly #until = new Map<string, number>();
  readonly #most: number;
  constructor(most = 20_000) {
    this.#most = most;
  }

  /** Seconds this caller still has to wait; 0: ask the database. */
  wait(who: string, now: number): number {
    const until = this.#until.get(who) ?? 0;
    if (until > now) return Math.ceil((until - now) / 1000);
    this.#until.delete(who);
    return 0;
  }

  note(who: string, seconds: number, now: number): void {
    this.#until.delete(who); // to the end of the line: the oldest goes first
    this.#until.set(who, now + Math.min(seconds * 1000, LONGEST_MS));
    const [oldest] = this.#until.keys();
    if (this.#until.size > this.#most && oldest !== undefined) this.#until.delete(oldest);
  }
}

const last = new Refusals();
/** The same phone or person: its address, and what it signs in or is a guest with. Read before anything is looked up. */
function whoOf({ ip, headers }: Request): string {
  const parts = [ip, headers.authorization, headers["x-viewer-ticket"]];
  return createHash("sha256").update(JSON.stringify(parts)).digest("base64url");
}
/** Seconds the sender still has to wait; 0: go on. */
export const stillRefused = (req: Request): number =>
  last.wait(whoOf(req), systemClock.now().getTime());
export const noteRefusal = (req: Request, seconds: number): void => {
  last.note(whoOf(req), seconds, systemClock.now().getTime());
};
