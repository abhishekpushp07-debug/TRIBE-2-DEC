// VD-303, VD-305, VD-321: one signed pass per drama for whoever may play its locked episodes. The access check is one
// statement; the pass is never stored, and a revoked grant ends with the pass in hand, at most 90 minutes later.
import { Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { ErrorCode } from "@tribe/policy";
import { sendProblem } from "../../problem";
import { isId } from "../shared";
import { asViewer, caller } from "../watch/ticket";
import { makePasses, nowSecond, type Open, signer } from "./play";

const LIFE = 90 * 60;
const DOWNLOAD = 7 * 86_400;

type Row = { refusal: ErrorCode | null } & (Open | { id: null; whole: number | null });
// Row security shows the drama to everyone while it is public and to its owner always. A held or removed one plays for nobody.
// The owner and an endless grant are open until Infinity. A UA16 drama has no public address, so its free episodes come
// from here too, for guests as well, once the device has done the age step ($2).
const ACCESS = `
  with g as (select episode_id, coalesce(valid_until, 'infinity') as until from app.grants
      where drama_id = $1 and account_id = (select app.me()) and revoked_at is null and (valid_until is null or valid_until > now())),
    d as (select *, case when mine then 'infinity' else (select max(until) from g where episode_id is null) end as whole
      from (select id, free_episodes, coalesce(rating = 'UA16', false) as grown_only, coalesce(owner_id = (select app.me()), false) as mine
        from app.dramas where id = $1 and not held and state <> 'removed') x)
  select case when exists (select from app.pass_blocks where viewer_id in ((select app.me()), (select app.viewer_id())) and until > now()) then 'FORBIDDEN'
      when (select app.me()) is null and not d.grown_only then 'NOT_AUTHENTICATED'
      when d.grown_only and not d.mine and not $2 then 'AGE_CHECK_REQUIRED'
      when d.whole is null and not d.grown_only and not exists (select from g) then 'EPISODE_LOCKED' end as refusal,
    extract(epoch from d.whole)::float8 as whole, e.id, e.number, m.package,
    extract(epoch from case when d.grown_only and e.number <= d.free_episodes then 'infinity'
      else (select max(until) from g where g.episode_id = e.id) end)::float8 as single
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
  async pass(@Req() req: Request, @Res() res: Response): Promise<void> {
    const who = caller(req, res);
    if (!who) return;
    const sign = signer();
    if (!sign) {
      sendProblem(res, "PLAYBACK_UNAVAILABLE", {}, { "retry-after": "30" });
      return;
    }
    const { query } = req;
    const drama = String(req.params.id);
    const download = query.download === "1";
    const rows = isId(drama)
      ? (await asViewer(who, (c) => c.query<Row>(ACCESS, [drama, who.grown]))).rows
      : [];
    const open = openUntil(rows, download ? nowSecond() + DOWNLOAD : 0);
    const no = refusal(rows, open, download);
    if (no) {
      sendProblem(res, no);
      return;
    }
    const life = download ? DOWNLOAD : LIFE;
    const from =
      typeof query.from === "string" && /^\d{1,3}$/u.test(query.from) ? Number(query.from) : 0;
    res.status(200).json(makePasses(sign, open, { drama, viewer: who.viewer, life, from }));
  }
}
