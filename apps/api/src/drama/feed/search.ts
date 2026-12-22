// VD-413 to VD-417 (plan 07): the search. One answer for one tidied text and its filters, the same for guest and member.
import { Controller, Get, Req, Res } from "@nestjs/common";
import { SlidingLimiter, systemClock } from "@tribe/policy";
import { SearchQuery, validate } from "@tribe/validators";
import type { Request, Response } from "express";
import { sendProblem } from "../../problem";
import { publicJson } from "../edge";
import { nameOf, signOf } from "./search-ask";
import { answer } from "./search-sql";

/** One address may ask for this many words in a minute that nothing is found for and that no copy answers. */
const NONSENSE = 60;

@Controller("api/v1/public")
export class SearchController {
  private readonly nonsense = new SlidingLimiter(NONSENSE, 60_000, 10_000, systemClock);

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
    const address = String(req.ip);
    const wait = this.nonsense.peek(address);
    if (wait > 0) {
      const later = { "cache-control": "no-store", "retry-after": String(wait) };
      sendProblem(res, "RATE_LIMITED", {}, later);
      return;
    }
    await publicJson(req, res, `search:${nameOf(value)}:${after}`, "search", () =>
      answer(value, () => this.nonsense.hit(address)),
    );
  }
}
