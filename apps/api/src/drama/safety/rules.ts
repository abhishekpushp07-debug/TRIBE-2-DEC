// The rules and terms (VD-717): the current edition for anybody, and one acceptance per person and edition.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AcceptInput, PublishInput } from "@tribe/validators";
import { db } from "../../db";
import type { Operation } from "../shared";
import { bodyOf, listOf, obj, operation, text, whole, yes } from "./kit";
import { asMember, asStaff, oneRow } from "./staff";

const NOW = `select r.scope, r.edition, r.locale, r.body, r.digest, r.published_at as "publishedAt"
  from unnest(array['community', 'creator', 'privacy']) s cross join lateral app.rules_now(s) r order by r.scope, r.locale`;

@Controller("api/v1")
export class RulesController {
  @Get("public/rules") async read(@Res() res: Response): Promise<void> {
    res.status(200).json({ items: (await db().query<object>(NOW)).rows });
  }

  @Get("me/rules") async open(@Res() res: Response): Promise<void> {
    await asMember(res, oneRow("select app.rules_open() as open", []));
  }

  @Post("me/rules") async accept(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(AcceptInput, req, res);
    if (input === null) return;
    const sql = "select app.accept_rules($1, $2, $3) as accepted";
    await asMember(res, oneRow(sql, [input.scope, input.edition, input.digest]));
  }

  @Post("staff/rules") async publish(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(PublishInput, req, res);
    if (input === null) return;
    const work = oneRow("select app.rules_publish($1, $2, $3) as edition", [
      input.scope,
      input.en,
      input.hi,
    ]);
    await asStaff(res, "publishRules", work);
  }
}

const EDITION = obj({
  scope: text,
  edition: whole,
  locale: text,
  body: text,
  digest: text,
  publishedAt: text,
});
export const rulesOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/public/rules",
    id: "getRules",
    summary: "The current community rules, creator terms and privacy notice in both languages",
    output: listOf(EDITION),
    refuses: [],
  }),
  operation({
    route: "get /api/v1/me/rules",
    id: "getOpenRules",
    summary: "Which rules the caller has to accept before the next upload, release or comment",
    output: obj({ open: { type: "array", items: text } }),
    refuses: [],
  }),
  operation({
    route: "post /api/v1/me/rules",
    id: "acceptRules",
    summary:
      "Accept the current edition, named by its number and the digest of the text that was read",
    input: AcceptInput,
    output: obj({ accepted: yes }),
    refuses: ["VALIDATION_FAILED", "REVISION_CHANGED"],
  }),
  operation({
    route: "post /api/v1/staff/rules",
    id: "publishRules",
    summary: "Staff: publish the next edition of a text in both languages at once",
    input: PublishInput,
    status: 201,
    output: obj({ edition: whole }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN"],
  }),
];
