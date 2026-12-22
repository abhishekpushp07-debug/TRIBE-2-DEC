import { Controller, Get, Res } from "@nestjs/common";
import type { Response } from "express";
import type { Pool } from "pg";
import { sendProblem } from "./problem";
import { Readiness } from "./readiness/api";

let readiness: Readiness | undefined;
/** The pool has one connection of its own (db.ts watchPool): readiness never waits behind user traffic. Returns after the first check. */
export async function watchDatabase(own: Pool): Promise<() => void> {
  const watching = readiness = new Readiness(own);
  await watching.start();
  return () => watching.stop();
}

@Controller("api")
export class HealthController {
  // REQ-1102/1103: for people, monitors and the app. The answer is the last check's, at once.
  @Get("health")
  health(@Res() res: Response): void {
    if (readiness?.answering) res.json({ ok: true, db: true });
    else sendProblem(res, "DB_UNAVAILABLE", {}, { "retry-after": "5" });
  }
  // VD-907.07: the host routes traffic by this status alone.
  @Get("health/machine")
  machine(@Res() res: Response): void {
    if (readiness?.ready) res.json({ ok: true });
    else sendProblem(res, "DB_UNAVAILABLE", {}, { "retry-after": "5" });
  }
}
