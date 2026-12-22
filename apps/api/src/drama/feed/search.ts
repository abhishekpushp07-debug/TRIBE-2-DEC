// VD-413 to VD-417 (plan 07): the search. One answer for one tidied text and its filters, the same for guest and member.
import { Controller, Get, Req, Res } from "@nestjs/common";
import { SearchQuery, validate } from "@tribe/validators";
import type { Request, Response } from "express";
import { sendProblem } from "../../problem";
import { publicJson } from "../edge";
import { nameOf, signOf } from "./search-ask";
import { nonsense } from "./search-empty";
import { answer } from "./search-sql";

@Controller("api/v1/public")
export class SearchController {
  @Get("search")
  async page(@Req() req: Request, @Res() res: Response): Promise<void> {
    const asked = validate(SearchQuery, req.query);
    if (!asked.ok) {
      sendProblem(res, "VALIDATION_FAILED", { issues: asked.issues });
      return;
    }
    const { value } = asked;
    const { after = signOf(value) } = value;
    if (!after.startsWith(signOf(value))) {
      sendProblem(res, "VALIDATION_FAILED", { issues: [{ path: "after", code: "invalid" }] });
      return;
    }
    const { wait, count } = nonsense(req);
    if (wait > 0) {
      const later = { "cache-control": "no-store", "retry-after": String(wait) };
      sendProblem(res, "RATE_LIMITED", {}, later);
      return;
    }
    const key = `search:${nameOf(value)}:${after}`;
    await publicJson(req, res, key, "search", () => answer(value, count));
  }
}
