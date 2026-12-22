// VD-413 to VD-417 (plan 07): the search. One answer for one tidied text and its filters, the same for guest and member.
import { createHash } from "node:crypto";
import { Controller, Get, Req, Res } from "@nestjs/common";
import { SearchQuery, filtersOf, validate } from "@tribe/validators";
import type { Request, Response } from "express";
import { sendProblem } from "../../problem";
import { publicJson } from "../edge";
import { asks } from "./search-ask";
import { searchPage } from "./search-sql";

const SORT = { best: "quality", newest: "released", watched: "watched" } as const;
async function search(asked: SearchQuery): Promise<object> {
  return searchPage({
    ...(await asks(asked)),
    q: asked.q,
    onlyChannels: asked.kind === "channels",
    filters: filtersOf(asked),
    sort: SORT[asked.sort],
    ua16: asked.ua16,
    sign: signOf(asked),
    after: asked.after?.split(".").slice(1) ?? [],
  });
}

/** Every member of a query that changes its answer, except the place in it. */
const nameOf = ({ after: _, ...asked }: SearchQuery): string => JSON.stringify(asked);
/** A page's mark begins with the sign of its search, so another search refuses it. */
const signOf = (asked: SearchQuery): string =>
  createHash("sha256").update(nameOf(asked)).digest("base64url").slice(0, 8);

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
    await publicJson(req, res, `search:${nameOf(value)}:${after}`, "search", () => search(value));
  }
}
