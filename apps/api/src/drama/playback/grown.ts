// VD-302.09: the episodes of a drama with the free addresses that a shared answer leaves out for UA16. The edge checks the age
// pass and asks us with its own key; every phone behind it gets the same bytes, so the edge keeps them like any other page.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { sendProblem } from "../../problem";
import { missing, publicJson } from "../edge";
import { moreEpisodes, NUMBER } from "../catalogue/pages";
import { isId } from "../shared";
import { fromEdge } from "./age";
import { grownPlay } from "./play";

@Controller("api/v1/grown/dramas")
export class GrownController {
  @Get(":id/:after")
  async episodes(@Req() req: Request, @Res() res: Response): Promise<void> {
    const { id, after } = req.params;
    if (!fromEdge(req)) {
      sendProblem(res, "AGE_CHECK_REQUIRED");
      return;
    }
    if (!isId(id) || !NUMBER.test(String(after))) {
      missing(res);
      return;
    }
    const load = () => moreEpisodes(id, Number(after), grownPlay);
    await publicJson(req, res, `grown:${id}:${String(after)}`, "episodes", load);
  }
}
