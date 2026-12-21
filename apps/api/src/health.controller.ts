import { Controller, Get, Res } from "@nestjs/common";
import type { Response } from "express";
import { db } from "./db";
import { sendProblem } from "./problem";

async function databaseReady(): Promise<boolean> {
  try {
    const { rows } = await db().query<{ one: unknown }>("select 1 as one");
    return rows.length === 1 && rows[0]?.one === 1;
  } catch {
    return false;
  }
}

@Controller("api")
export class HealthController {
  // REQ-1102/1103: the host routes traffic by status alone.
  @Get("health")
  async health(@Res() res: Response): Promise<void> {
    if (await databaseReady()) {
      res.json({ ok: true, db: true });
    } else {
      sendProblem(res, "DB_UNAVAILABLE", {}, { "retry-after": "5" });
    }
  }
}
