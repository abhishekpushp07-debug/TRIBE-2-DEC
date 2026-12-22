// VD-619.01 to VD-619.07: a creator reads the sell plan of a drama as it counts now or counted once, and changes it under If-Match:
// new terms, on, or off.
import { Controller, Get, Patch, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { PlanAsk, PlanInput, validate } from "@tribe/validators";
import { db, withActor } from "../../db";
import { expected, input, pathId, Refused, signed } from "../catalogue/reply";
import { toChange, toRead } from "./kit";
import { planOf, savePlan, versionOf } from "./plan-rows";

@Controller("api/v1/dramas")
export class PlanController {
  @Get(":id/plan")
  read(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const [id, asked] = [pathId(req), validate(PlanAsk, req.query)];
      if (!asked.ok) throw new Refused("VALIDATION_FAILED", { issues: asked.issues });
      const plan = await withActor(db(), me.ctx, async (c) => {
        await toRead(c, id, "sell");
        return planOf(c, id, asked.value.at);
      });
      res.json(plan);
    });
  }

  @Patch(":id/plan")
  change(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const [id, body, version] = [pathId(req), input(PlanInput, req), expected(req)];
      const plan = await withActor(db(), me.ctx, async (c) => {
        await toChange(c, id, "sell");
        if ((await versionOf(c, id)) !== version) throw new Refused("REVISION_CHANGED");
        await savePlan(c, id, body);
        return planOf(c, id);
      });
      res.json(plan);
    });
  }
}
