// VD-303, VD-305, VD-321: one signed pass per drama for whoever may play its locked episodes. The access check is one
// statement; the pass is never stored, and a revoked grant ends with the pass in hand, at most 90 minutes later.
import { Controller, Param, Post, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import type { ErrorCode } from "@tribe/policy";
import { db, withActor } from "../../db";
import { sendProblem } from "../../problem";
import { isId, signedIn } from "../shared";
import { makePasses, nowSecond, type Open, signer } from "./play";

const LIFE = 90 * 60;
const DOWNLOAD = 7 * 86_400;

type Row = { refusal: ErrorCode | null } & (Open | { id: null; whole: number | null });
// Row security shows the drama to everyone while it is public and to its owner always. A held or removed one plays for nobody.
// The owner and an endless grant are open until Infinity.
const ACCESS = `
  with g as (select episode_id, coalesce(valid_until, 'infinity') as until from app.grants
      where drama_id = $1 and account_id = (select app.me()) and revoked_at is null and (valid_until is null or valid_until > now())),
    d as (select id, case when owner_id = (select app.me()) then 'infinity' else (select max(until) from g where episode_id is null) end as whole
      from app.dramas where id = $1 and not held and state <> 'removed')
  select case when exists (select from app.pass_blocks where viewer_id = (select app.me()) and until > now()) then 'FORBIDDEN'
      when d.whole is null and not exists (select from g) then 'EPISODE_LOCKED' end as refusal,
    extract(epoch from d.whole)::float8 as whole, e.id, e.number, m.package,
    extract(epoch from (select max(until) from g where g.episode_id = e.id))::float8 as single
  from d left join (app.episodes e join app.media_assets m on m.id = e.media_id and m.state = 'ready')
    on e.drama_id = d.id and not e.held and e.state <> 'removed'
  order by e.number`;

/** The episodes open until at least `need`; a whole-drama grant that ends sooner counts for nothing. */
function openUntil(rows: readonly Row[], need: number): Open[] {
  const long = (end: number | null) => (end !== null && end >= need ? end : null);
  return rows
    .filter((r) => r.id !== null)
    .map((r) => ({ ...r, whole: long(r.whole), single: long(r.single) }))
    .filter((r) => r.whole !== null || r.single !== null);
}
function refusal(rows: readonly Row[], open: readonly Open[], download: boolean): ErrorCode | null {
  const [first] = rows;
  if (!first) return "NOT_FOUND";
  if (first.refusal || open.length > 0) return first.refusal;
  return download ? "MOVE_REFUSED" : "EPISODE_LOCKED";
}

@Controller("api/v1/dramas")
export class PassController {
  @Post(":id/pass")
  async pass(
    @Param("id") drama: string,
    @Query() query: Record<string, unknown>,
    @Res() res: Response,
  ): Promise<void> {
    const session = signedIn(res);
    if (!session) return;
    const sign = signer();
    if (!sign) {
      sendProblem(res, "PLAYBACK_UNAVAILABLE", {}, { "retry-after": "30" });
      return;
    }
    const download = query.download === "1";
    const rows = isId(drama)
      ? (await withActor(db(), session.ctx, (c) => c.query<Row>(ACCESS, [drama]))).rows
      : [];
    const open = openUntil(rows, download ? nowSecond() + DOWNLOAD : 0);
    const no = refusal(rows, open, download);
    if (no) {
      sendProblem(res, no);
      return;
    }
    const life = download ? DOWNLOAD : LIFE;
    const from = /^\d{1,3}$/u.test(String(query.from)) ? Number(query.from) : 0;
    res.status(200).json(makePasses(sign, open, { drama, viewer: session.accountId, life, from }));
  }
}
