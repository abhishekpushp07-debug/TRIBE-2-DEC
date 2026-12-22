// VD-108, VD-118 to VD-120 (plan 07): the routes everyone may read. The key of an answer names every input of its page.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { sendProblem } from "../../problem";
import { missing, publicJson } from "../edge";
import { fromEdge } from "../playback/age";
import { grownPlay } from "../playback/play";
import { isId } from "../shared";
import { channelPage, dramaPage, moreEpisodes, sharePage } from "./pages";

const HANDLE = /^[a-z][a-z0-9_]{2,29}$/u;
const CODE = /^[0-9a-hjkmnp-tv-z]{10}$/u;
/** Where a page of dramas ended: the release time in microseconds and the id of its last drama. */
const CURSOR = /^(\d{1,16})\.([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/u;
/** Where a page of episodes ended: an episode number, 0 to 500. */
const NUMBER = /^(?:0|[1-9]\d?|[1-4]\d\d|500)$/u;

function badAfter(res: Response): void {
  sendProblem(res, "VALIDATION_FAILED", { issues: [{ path: "after", code: "invalid" }] });
}

@Controller("api/v1/public")
export class PublicController {
  @Get("channels/:handle")
  async channel(@Req() req: Request, @Res() res: Response): Promise<void> {
    const handle = String(req.params.handle).toLowerCase();
    if (!HANDLE.test(handle)) {
      missing(res);
      return;
    }
    const { after = "" } = req.query;
    const cursor = after === "" ? [] : CURSOR.exec(typeof after === "string" ? after : "-");
    if (!cursor) {
      badAfter(res);
      return;
    }
    const key = `channel:${handle}:${cursor.at(0) ?? ""}`;
    await publicJson(req, res, key, "channel", () => channelPage(handle, cursor));
  }

  @Get("dramas/:id")
  async drama(@Req() req: Request, @Res() res: Response): Promise<void> {
    const { id } = req.params;
    if (!isId(id)) {
      missing(res);
      return;
    }
    await publicJson(req, res, `drama:${id}`, "drama", () => dramaPage(id));
  }

  @Get("dramas/:id/episodes")
  async episodes(@Req() req: Request, @Res() res: Response): Promise<void> {
    const { id } = req.params;
    if (!isId(id)) {
      missing(res);
      return;
    }
    const { after = "0" } = req.query;
    if (typeof after !== "string" || !NUMBER.test(after)) {
      badAfter(res);
      return;
    }
    const load = () => moreEpisodes(id, Number(after));
    await publicJson(req, res, `episodes:${id}:${after}`, "episodes", load);
  }

  @Get("s/:code")
  async share(@Req() req: Request, @Res() res: Response): Promise<void> {
    const code = String(req.params.code).toLowerCase();
    if (!CODE.test(code)) {
      missing(res);
      return;
    }
    await publicJson(req, res, `share:${code}`, "share", () => sharePage(code));
  }
}

/**
 * VD-302.09: the episodes of a drama with the free addresses that a shared answer leaves out for UA16. The edge checks the age
 * pass and asks us with its own key; every phone behind it gets the same bytes, so the edge keeps them like any other page.
 */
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
