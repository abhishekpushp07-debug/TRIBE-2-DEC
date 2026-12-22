// VD-913.01: how many calls this process answered in the last ten seconds, how many of them with an error of ours, and how many watch
// records came with them. The live page adds up all processes; when none tells anything, it says unknown and not zero.
import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import type { Pool } from "pg";
import { log } from "../../log";
import { codeOf } from "../watch/answer";

const EVERY_MS = 10_000;
const NONE = { calls: 0, errors: 0, records: 0 };
const counted = { ...NONE };

function recordsIn(body: unknown): number {
  if (!(body instanceof Object) || !("beacons" in body)) return 0;
  return Array.isArray(body.beacons) ? body.beacons.length : 0;
}
export const countCalls: RequestHandler = (req, res, next) => {
  if (req.path.startsWith("/api/v1/")) {
    res.once("close", () => {
      counted.calls += 1;
      if (res.statusCode >= 500) counted.errors += 1;
      const refused = res.statusCode >= 400 && res.statusCode < 500;
      if (req.path === "/api/v1/viewer/beacons" && !refused) counted.records += recordsIn(req.body);
    });
  }
  next();
};

/** Tells the counts every ten seconds; what could not be told is dropped, because it would be old by the next time. */
export function startCalls(pool: Pool): () => void {
  const me = randomUUID();
  const tell = async (): Promise<void> => {
    const { calls, errors, records } = counted;
    Object.assign(counted, NONE);
    await pool.query("select app.live_report($1, $2, $3, $4)", [me, calls, errors, records]);
  };
  const failed = (error: unknown) => {
    log("live_report_failed", { code: codeOf(error) });
  };
  const timer = setInterval(() => void tell().catch(failed), EVERY_MS).unref();
  return () => {
    clearInterval(timer);
  };
}
