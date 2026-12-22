import { Controller, Get, Res } from "@nestjs/common";
import type { Response } from "express";
import { openPool } from "./db";
import { sendProblem } from "./problem";
import { Readiness } from "./readiness/api";

let readiness: Readiness | undefined;
/** One connection of its own: readiness never waits behind user traffic. Returns after the first check. */
export async function watchDatabase(url: string, ca: string): Promise<() => Promise<void>> {
  const own = openPool(url, ca, { max: 1, connectionTimeoutMillis: 1000, query_timeout: 1000, allowExitOnIdle: true });
  const watching = readiness = new Readiness(own);
  await watching.start();
  return async () => { watching.stop(); await own.end().catch(() => {}); };
}

@Controller("api")
export class HealthController {
  // REQ-1102/1103: the host routes traffic by status alone. The answer is the last check's, at once.
  @Get("health")
  health(@Res() res: Response): void {
    if (readiness?.ready) res.json({ ok: true, db: true });
    else sendProblem(res, "DB_UNAVAILABLE", {}, { "retry-after": "5" });
  }
}
