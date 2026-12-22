// VD-312: what comes after an episode. One answer for everyone, so it holds the address of a free episode only, and of a locked
// one neither the package nor anything that lies inside it. A holder's phone lays the own passes over these cards.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { sendProblem } from "../../problem";
import { nextEpisodes } from "../catalogue/pages";
import { missing, publicJson } from "../edge";
import { isId } from "../shared";

/** Episode numbers end at 500 (0017), so every higher number asks for the same empty end. */
const LAST = 500;
const NUMBER = /^(?:0|[1-9]\d{0,3})$/u;

@Controller("api/v1/public/dramas")
export class NextController {
  @Get(":id/next")
  async next(@Req() req: Request, @Res() res: Response): Promise<void> {
    const { id } = req.params;
    const { after = "0" } = req.query;
    if (!isId(id)) {
      missing(res);
      return;
    }
    if (typeof after !== "string" || !NUMBER.test(after)) {
      sendProblem(res, "VALIDATION_FAILED", { issues: [{ path: "after", code: "invalid" }] });
      return;
    }
    const number = Math.min(Number(after), LAST);
    await publicJson(req, res, `next:${id}:${number}`, "episodes", () => nextEpisodes(id, number));
  }
}
