// One way to answer for the play and watch routes: a value, a refusal by its code, or "the database is away, come back".
import type { Response } from "express";
import type { ErrorCode } from "@tribe/policy";
import { sendProblem } from "../../problem";

export class Refusal extends Error {
  readonly code: ErrorCode;
  /** Seconds until the caller should try again; 0 leaves the header out. */
  readonly retryAfter: number;
  /** More members of the answer, such as why a drama left. */
  readonly extra: Record<string, unknown>;
  constructor(code: ErrorCode, retryAfter = 0, extra: Record<string, unknown> = {}) {
    super(code);
    this.code = code;
    this.retryAfter = retryAfter;
    this.extra = extra;
  }
}

export const codeOf = (error: unknown): string =>
  error instanceof Error && "code" in error ? String(error.code) : "";
const AWAY =
  /^(?:ECONN|EPIPE|ETIMEDOUT|EHOST|ENET|ENOTFOUND|EAI_AGAIN|08|25006|53|57P|57014|55P03)/u;
/**
 * The database did not answer: a lost or refused connection, a name without an address, a time-out, a server that is stopping, or
 * one that only reads after a failover. Anything else is a bug.
 */
export function databaseAway(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return AWAY.test(codeOf(error)) || /timeout|terminated|not queryable/iu.test(error.message);
}
function refusalOf(error: unknown): Refusal {
  if (error instanceof Refusal) return error;
  if (databaseAway(error)) return new Refusal("PLAYBACK_UNAVAILABLE", 30);
  throw error;
}

/** Everything these routes answer belongs to one viewer, so nothing is ever stored on the way. */
export async function answer(res: Response, work: () => Promise<unknown>): Promise<void> {
  try {
    const value = await work();
    res.setHeader("cache-control", "private, no-store");
    if (value === undefined) res.status(204).end();
    else res.status(200).json(value);
  } catch (error) {
    const { code, retryAfter, extra } = refusalOf(error);
    sendProblem(res, code, extra, retryAfter > 0 ? { "retry-after": String(retryAfter) } : {});
  }
}
