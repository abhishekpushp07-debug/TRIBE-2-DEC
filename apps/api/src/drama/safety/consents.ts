// Four separate choices (VD-718), each a no until its owner says yes, each kept as dated rows.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { ConsentInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { bodyOf, obj, operation, yes } from "./kit";
import { asMember } from "./staff";

const LAST = `select distinct on (purpose) purpose, given from app.consents
  where account_id = app.me() order by purpose, created_at desc, id desc`;
const SAY = "select app.consent($1, $2, $3, $4, $5)";
async function choices(c: PoolClient): Promise<object> {
  const { rows } = await c.query<{ purpose: string; given: boolean }>(LAST);
  const said = Object.fromEntries(rows.map((r) => [r.purpose, r.given]));
  return { messages: false, suggestions: false, research: false, offers: false, ...said };
}

@Controller("api/v1/me/consents")
export class ConsentsController {
  @Get() async read(@Res() res: Response): Promise<void> {
    await asMember(res, choices);
  }

  @Post() async say(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(ConsentInput, req, res);
    if (input === null) return;
    const { purpose, given, edition, locale, at } = input;
    await asMember(res, async (c) => {
      await c.query(SAY, [purpose, given, edition, locale, at]);
      return choices(c);
    });
  }
}

const CHOICES = obj({ messages: yes, suggestions: yes, research: yes, offers: yes });
export const consentOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/me/consents",
    id: "getConsents",
    summary: "What the caller allows: messages, suggestions from history, research, offers",
    output: CHOICES,
    refuses: [],
  }),
  operation({
    route: "post /api/v1/me/consents",
    id: "setConsent",
    summary: "One choice; a no always counts, a yes only if it is newer and saw the current text",
    input: ConsentInput,
    output: CHOICES,
    refuses: ["VALIDATION_FAILED", "REVISION_CHANGED", "MOVE_REFUSED"],
  }),
];
