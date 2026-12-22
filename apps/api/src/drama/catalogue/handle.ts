// VD-107.08 (plan 07): may I have this handle? One word and never a reason: whether somebody has it, gave it up long ago or
// nobody may have it is not told, and a minute has too few questions to list the names of the platform.
import { Controller, Get, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { WindowLimiter, systemClock } from "@tribe/policy";
import { Handle, validate } from "@tribe/validators";
import { db, withActor } from "../../db";
import { sendProblem } from "../../problem";
import { signed } from "./reply";

/** Of one account, in this process. */
const questions = new WindowLimiter(30, 60_000, 10_000, systemClock);

@Controller("api/v1/handles")
export class HandleController {
  @Get(":handle")
  ask(@Param("handle") asked: string, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const wait = questions.hit(me.accountId);
      if (wait > 0) {
        sendProblem(res, "RATE_LIMITED", {}, { "retry-after": String(wait) });
        return;
      }
      const handle = validate(Handle, asked);
      if (!handle.ok) {
        res.json({ answer: "invalid" });
        return;
      }
      const { rows } = await withActor(db(), me.ctx, (c) =>
        c.query<{ free: boolean }>("select app.handle_free($1) as free", [handle.value]),
      );
      res.json({ answer: rows[0]?.free === true ? "available" : "unavailable" });
    });
  }
}
