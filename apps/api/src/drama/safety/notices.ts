// What the creator hears and may do about it (VD-706 to VD-708): notices, one appeal, and their own record.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AppealInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { type ClaimFacts, claimWords } from "./claim-texts";
import { idAndBody, listOf, obj, operation, text, whole, yes } from "./kit";
import { type Notice, inBoth } from "./notice-texts";
import { asMember, oneRow } from "./staff";

// appeal: how it stands, or "possible" as long as one can be sent. Anybody can claim, so claims never fill more than half the page.
const LIST = `select n.id, n.kind, n.rule, n.target_kind as "targetKind", n.target_id as "targetId", n.until, n.detail, n.maker, n.created_at as "createdAt",
    case when n.kind in ('removed', 'channel_ended', 'labelled') then n.created_at + interval '365 days' end as "appealUntil",
    case when a.id is not null then coalesce(a.outcome, 'open') when app.may_appeal(n) then 'possible' end as appeal,
    app.can_counter(n.restriction_id) as "canCounter", app.notice_claim(n.id) as claim
  from (select * from app.notices where owner_id = app.me() and (kind <> 'claimed' or id in (select x.id from app.notices x
      where x.owner_id = app.me() and x.kind = 'claimed' order by x.created_at desc, x.id desc limit 50))
    order by created_at desc, id desc limit 100) n
    left join app.appeals a on a.restriction_id = n.restriction_id or (a.restriction_id is null and a.case_id = n.case_id)
  union all select b.id, b.kind, 'rules', 'service', b.id, null, null, null, b.created_at, null, null, false, null from app.broadcasts b
  order by "createdAt" desc, id desc limit 100`;
const STANDING = `select l.per_day as "uploadsPerDay", l.paused_until as "pausedUntil", coalesce((select jsonb_agg(jsonb_build_object(
      'level', s.level, 'rule', s.rule, 'createdAt', s.created_at, 'endsAt', s.ends_at, 'pausedUntil', s.paused_until) order by s.created_at desc)
    from app.strikes s where s.account_id = app.me() and s.voided_at is null and s.ends_at > now()), '[]') as strikes
  from app.upload_limit() l`;

@Controller("api/v1/me")
export class NoticesController {
  @Get("notices") async list(@Res() res: Response): Promise<void> {
    await asMember(res, async (c) => {
      const { rows } = await c.query<Notice & { claim: ClaimFacts | null }>(LIST);
      return { items: rows.map((n) => ({ ...n, ...(claimWords(n) ?? inBoth(n)) })) };
    });
  }

  @Post("notices/:id/appeal") async appeal(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const given = idAndBody(AppealInput, req, res);
    if (given === null) return;
    const { id, input } = given;
    await asMember(res, oneRow("select app.appeal($1, $2) as id", [id, input.text]), 201);
  }

  @Get("standing") async standing(@Res() res: Response): Promise<void> {
    await asMember(res, oneRow(STANDING, []));
  }
}

const maybe = { type: ["string", "null"] };
export const SAID = obj({ title: text, body: text });
/** Number, episodes and days of the claim a notice is about. */
export const CLAIM = obj({
  number: text,
  episodes: { type: "array", items: whole },
  dueAt: maybe,
  returnAt: maybe,
  courtAt: maybe,
});
const NOTICE = obj({
  id: text,
  kind: text,
  rule: text,
  targetKind: text,
  targetId: text,
  until: maybe,
  detail: {
    ...maybe,
    description: "The new rating, or file: the AI label comes from the file itself",
  },
  maker: { ...maybe, description: "The AI tool that the file names" },
  createdAt: text,
  appealUntil: maybe,
  appeal: {
    type: ["string", "null"],
    enum: ["possible", "open", "upheld", "overturned", null],
    description: "For something held until a person has looked: the owner's answer to that person",
  },
  canCounter: yes,
  claim: { ...CLAIM, type: ["object", "null"] },
  en: SAID,
  hi: SAID,
});
const STRIKE = obj({ level: text, rule: text, createdAt: text, endsAt: text, pausedUntil: maybe });
export const noticeOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/me/notices",
    id: "listMyNotices",
    summary: "What was hidden, removed, lifted or counted against the caller, in Hindi and English",
    output: listOf(NOTICE),
    refuses: [],
  }),
  operation({
    route: "post /api/v1/me/notices/{id}/appeal",
    id: "appealNotice",
    summary:
      "One appeal against a removal or an AI label, within a year; another person decides. For a hold: one answer to its case",
    input: AppealInput,
    status: 201,
    output: obj({ id: text }),
    refuses: ["VALIDATION_FAILED", "NOT_FOUND", "MOVE_REFUSED"],
  }),
  operation({
    route: "get /api/v1/me/standing",
    id: "getMyStanding",
    summary: "The caller's strikes that still count, a pause, and how many uploads a day are open",
    output: obj({
      uploadsPerDay: whole,
      pausedUntil: maybe,
      strikes: { type: "array", items: STRIKE },
    }),
    refuses: [],
  }),
];
