import { Controller, Get, Res } from "@nestjs/common";
import type { Response } from "express";
import { db } from "./db";
import { sendProblem } from "./problem";
@Controller("api")
export class HealthController {
  // GET /api/health (REQ-1102/1103): ok only after a real PostgreSQL round-trip
  @Get("health") async health(@Res() res: Response): Promise<void> {
    try {
      const r = await db().query("select 1 as one");
      res.json({ ok: true, db: r.rows[0]?.one === 1 });
    } catch {
      sendProblem(res, "DB_UNAVAILABLE", {}, { "retry-after": "5" });
    }
  }
}
