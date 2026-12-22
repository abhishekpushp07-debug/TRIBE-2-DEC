// The rules and terms (VD-717): the current edition and every older one for anybody, which paragraph explains each code, and
// one acceptance per person and edition. The privacy notice is in privacy.ts, for it has its own languages and signatures.
import { Controller, Get, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { PARAGRAPHS, missingParagraphs } from "@tribe/policy";
import { AcceptInput, PublishInput } from "@tribe/validators";
import { db } from "../../db";
import { missing, publicJson } from "../edge";
import { bodyOf } from "./kit";
import { asMember, asStaff, oneRow } from "./staff";

const NOW = `select r.scope, r.edition, r.locale, r.body, r.digest, r.published_at as "publishedAt"
  from unnest(array['community', 'creator']) s cross join lateral app.rules_now(s) r order by r.scope, r.locale`;
const EDITIONS = `select scope, edition, published_at as "publishedAt" from app.rule_editions where locale = 'en'
  order by scope, edition desc`;
// Of an older privacy notice only the English text: whether another language of it was checked is the business of its own time.
const OLDER = `select locale, body, digest, published_at as "publishedAt" from app.rule_editions
  where scope = $1 and edition = $2 and (scope <> 'privacy' or locale = 'en') order by locale`;
const EDITION = /^[1-9]\d{0,5}$/u;

async function current(): Promise<object> {
  const [items, editions] = await Promise.all([
    db().query<object>(NOW),
    db().query<object>(EDITIONS),
  ]);
  return { items: items.rows, editions: editions.rows, codes: PARAGRAPHS };
}
async function older(scope: string, edition: number): Promise<object | null> {
  const { rows } = await db().query<object>(OLDER, [scope, edition]);
  return rows.length === 0 ? null : { scope, edition, items: rows };
}

/** Every code of the app leads to a paragraph of the community rules, so no edition of them may lack one. */
const NextEdition = PublishInput.superRefine(({ scope, ...languages }, ctx) => {
  if (scope !== "community") return;
  for (const [locale, body] of Object.entries(languages))
    for (const name of missingParagraphs(body))
      ctx.addIssue({ code: "custom", path: [locale, name] });
});

@Controller("api/v1")
export class RulesController {
  @Get("public/rules") async read(@Req() req: Request, @Res() res: Response): Promise<void> {
    await publicJson(req, res, "rules", "texts", current);
  }

  @Get("public/rules/:scope/:edition") async one(
    @Param() { scope = "", edition = "" }: Record<string, string>,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    if (!["community", "creator", "privacy"].includes(scope) || !EDITION.test(edition)) {
      missing(res);
      return;
    }
    const load = () => older(scope, Number(edition));
    await publicJson(req, res, `rules ${scope} ${edition}`, "texts", load);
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
    const input = bodyOf(NextEdition, req, res);
    if (input === null) return;
    const sql = "select app.rules_publish($1, $2, $3) as edition";
    await asStaff(res, "publishRules", oneRow(sql, [input.scope, input.en, input.hi]));
  }
}
