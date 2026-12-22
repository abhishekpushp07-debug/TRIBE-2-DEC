// Copyright claims (VD-709): anyone files one, its ticket opens the state, and the creator answers from their notice.
import { Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { ClaimInput } from "@tribe/validators";
import { sendProblem } from "../../problem";
import { fileClaim } from "./intake";
import { bodyOf, keyOf } from "./kit";
import { forHolder } from "./ticket";

@Controller("api/v1/public/claims")
export class ClaimsController {
  @Post() async file(@Req() req: Request, @Res() res: Response): Promise<void> {
    if (keyOf(req, res) === null) return;
    const input = bodyOf(ClaimInput, req, res);
    if (input !== null) await fileClaim(req, res, input);
  }

  @Post("state") async state(@Req() req: Request, @Res() res: Response): Promise<void> {
    const out = await forHolder(req, res, "select * from app.claim_state($1)");
    if (out !== null) res.status(200).json(out);
  }

  @Post("withdraw") async withdraw(@Req() req: Request, @Res() res: Response): Promise<void> {
    const sql = "select app.claim_withdraw($1) as withdrawn";
    const out = await forHolder(req, res, sql);
    if (out === null) return;
    if ("withdrawn" in out && out.withdrawn === true) res.status(200).json(out);
    else sendProblem(res, "MOVE_REFUSED");
  }
}
