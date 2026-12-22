// VD-322: the addresses of the web pages. The edge shows /s/<code> at the web host and asks here. A page is a public answer like
// any other: kept by the same rule, never looking at who asks, and the same for all.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { publicJson } from "../edge";
import { fileAt } from "./files";
import { guard } from "./html";
import { notice } from "./notice";
import { watchPage } from "./page";

const CODE = /^[0-9a-hjkmnp-tv-z]{10}$/u;
const FOR_EVER = "public, max-age=31536000, immutable";
const A_MINUTE = "public, max-age=60";

@Controller("api/v1/public/web")
export class WebController {
  @Get("s/:code")
  async watch(@Req() req: Request, @Res() res: Response): Promise<void> {
    guard(res);
    const code = String(req.params.code).toLowerCase();
    if (!CODE.test(code)) {
      notice(res, "unknown");
      return;
    }
    await publicJson(req, res, `web:${code}`, "share", () => watchPage(code), notice);
  }

  @Get(":file")
  file(@Req() req: Request, @Res() res: Response): void {
    const file = fileAt(String(req.params.file));
    if (!file) {
      guard(res);
      notice(res, "unknown");
      return;
    }
    res.removeHeader("x-correlation-id");
    res.setHeader("cache-control", file.now ? FOR_EVER : A_MINUTE);
    res.status(200).type("text/javascript").send(file.text);
  }
}
