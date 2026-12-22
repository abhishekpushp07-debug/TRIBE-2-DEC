// Copyright claims (VD-709): anyone files one, its ticket opens the state, and the creator answers from their notice.
import { Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { ClaimInput } from "@tribe/validators";
import { sendProblem } from "../../problem";
import { type ClaimFacts, claimWords, utc } from "./claim-texts";
import { fileClaim } from "./intake";
import { bodyOf, keyOf } from "./kit";
import { forHolder } from "./ticket";

interface State {
  notices: { kind: string; createdAt: string; claim: ClaimFacts }[];
}

@Controller("api/v1/public/claims")
export class ClaimsController {
  @Post() async file(@Req() req: Request, @Res() res: Response): Promise<void> {
    if (keyOf(req, res) === null) return;
    const input = bodyOf(ClaimInput, req, res);
    if (input !== null) await fileClaim(req, res, input);
  }

  @Post("state") async state(@Req() req: Request, @Res() res: Response): Promise<void> {
    const out = await forHolder<State>(req, res, "select * from app.claim_state($1)");
    if (out === null) return;
    const notices = out.notices.map((n) => ({
      ...n,
      createdAt: utc(n.createdAt),
      ...claimWords(n),
    }));
    res.status(200).json({ ...out, notices });
  }

  @Post("withdraw") async withdraw(@Req() req: Request, @Res() res: Response): Promise<void> {
    const sql = "select app.claim_withdraw($1) as withdrawn";
    const out = await forHolder<{ withdrawn: boolean }>(req, res, sql);
    if (out === null) return;
    if (out.withdrawn) res.status(200).json(out);
    else sendProblem(res, "MOVE_REFUSED");
  }
}
