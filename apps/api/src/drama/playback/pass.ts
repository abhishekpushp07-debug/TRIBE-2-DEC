// VD-303, VD-305, VD-321: one signed pass per drama for whoever may play its locked episodes. The access check and the note of
// the pass's number are one statement; the pass itself is never stored. Without a grant the last pass ends within 90 minutes.
import { randomBytes } from "node:crypto";
import { Body, Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { ErrorCode } from "@tribe/policy";
import { isId } from "../shared";
import { answer, Refusal } from "../watch/answer";
import { asViewer, caller, type Caller, tickets } from "../watch/ticket";
import { FINISH, HARD, isRunning, makePasses, type Open, renewPasses, signer } from "./play";

const LIFE = 75 * 60;
const DOWNLOAD = 7 * 86_400;

interface Drama {
  ai_made: boolean;
}
/** `closed` is the refusal when no episode is open. */
type Row = Drama & { refusal: ErrorCode | null; closed: ErrorCode } & (
    Open | { id: null; whole: number | null }
  );
// Row security shows the drama to everyone while it is public and to its owner always; a held or removed one plays for nobody, and
// what lies in a stopped channel is held (0036). The owner and an endless grant are open until Infinity. A UA16 drama has no
// public address, so its free episodes come from here too, for guests as well, once the device has done the age step ($2). A cut
// closes what the grant opened, never a free episode. Only a pass that opens a locked episode is noted: a line may name it.
const ACCESS = `
  with cut as (select exists (select from app.pass_blocks where viewer_id in ((select app.me()), (select app.viewer_id())) and (drama_id is null or drama_id = $1) and until > now()) as yes),
    g as (select episode_id, coalesce(valid_until, 'infinity') as until from app.grants
      where drama_id = $1 and account_id = (select app.me()) and revoked_at is null and valid_from <= now() and (valid_until is null or valid_until > now()) and not (select yes from cut)),
    d as (select *, case when mine and not (select yes from cut) then 'infinity' else (select max(until) from g where episode_id is null) end as whole
      from (select id, free_episodes, coalesce(rating = 'UA16', false) as grown_only, coalesce(owner_id = (select app.me()), false) as mine, coalesce(ai_made, false) as ai_made from app.dramas
        where id = $1 and not held and state <> 'removed') x),
    answer as (select case when $4::uuid is not null and not exists (select from app.sessions where id = $4 and revoked_at is null) then 'SESSION_EXPIRED'
      when d.grown_only and not d.mine and not $2 then 'AGE_CHECK_REQUIRED'
      when d.grown_only then null
      when (select yes from cut) then 'FORBIDDEN'
      when (select app.me()) is null then 'NOT_AUTHENTICATED'
      when d.whole is null and not exists (select from g) then 'EPISODE_LOCKED' end as refusal,
    d.whole, d.ai_made, e.id, e.number, m.package, d.grown_only and e.number <= d.free_episodes as free, (select max(until) from g where g.episode_id = e.id) as one
  from d left join (app.episodes e join app.media_assets m on m.id = e.media_id and m.state = 'ready')
    on e.drama_id = d.id and not e.held and e.state <> 'removed'),
    note as (insert into app.passes (day, number, viewer_id, drama_id, session_id, ends_at)
      select (ends at time zone 'Asia/Kolkata')::date, $3, coalesce((select app.me()), (select app.viewer_id())), $1, $4, ends
      from (select least(now() + make_interval(secs => $5), max(greatest(whole, one)) + interval '${FINISH} seconds') + interval '1 minute' as ends
        from answer where refusal is null having max(greatest(whole, one)) is not null) t)
  select refusal, case when (select yes from cut) then 'FORBIDDEN' else 'EPISODE_LOCKED' end as closed, ai_made, extract(epoch from whole)::float8 as whole, id, number, package,
    extract(epoch from case when free then 'infinity' else one end)::float8 as single from answer order by number`;

// A cut, a sign-out and a revoke take the same lock (0024) before they list the passes that are out: taken here in a statement of
// its own, the check below sees them, or they see the pass.
const LOCK = "select pg_advisory_xact_lock_shared(24, app.pass_lock($1))";

const isOpen = (r: Row): r is Extract<Row, Open> =>
  r.id !== null && (r.whole !== null || r.single !== null);
function openOf(rows: readonly Row[]): Drama & { open: Open[] } {
  const [first] = rows;
  if (!first) throw new Refusal("NOT_FOUND");
  if (first.refusal) throw new Refusal(first.refusal);
  const open = rows.filter(isOpen);
  if (open.length === 0) throw new Refusal(first.closed);
  return { open, ai_made: first.ai_made };
}

// Nothing is open: is it away, the drama or what the caller holds of it? Then he reads why, in the word of the public pages, and
// keeps his grant (VD-709.14).
const AWAY = `select x.reason from app.departures x where x.id = $1 or (x.drama_id = $1 and exists (select from app.grants g
    where g.drama_id = $1 and g.account_id = (select app.me()) and coalesce(g.episode_id, x.id) = x.id and g.revoked_at is null and (g.valid_until is null or g.valid_until > now())))
  order by x.id <> $1 limit 1`;

interface Ask {
  drama: string;
  number: string;
  life: number;
}
async function read(who: Caller, { drama, number, life }: Ask): Promise<Row[]> {
  if (!isId(drama)) return [];
  const longest = Math.max(life, HARD); // how far a renewal can reach
  const values = [drama, who.grown, number, who.session?.sessionId ?? null, longest];
  return asViewer(who, async (c) => {
    await c.query(LOCK, [who.viewer]);
    const { rows } = await c.query<Row>(ACCESS, values);
    if ((rows[0]?.refusal ?? null) === null && !rows.some(isOpen)) {
      const [away] = (await c.query<{ reason: string }>(AWAY, [drama])).rows;
      if (away) throw new Refusal("GONE", 0, away);
    }
    return rows;
  });
}
const startOf = (value: unknown) =>
  typeof value === "string" && /^\d{1,3}$/u.test(value) ? Number(value) : 0;
function edge(): NonNullable<ReturnType<typeof signer>> {
  const sign = signer();
  if (!sign) throw new Refusal("PLAYBACK_UNAVAILABLE", 30);
  return sign;
}
const SEAL = "pass";

@Controller("api/v1/dramas")
export class PassController {
  @Post(":id/pass")
  pass(@Req() req: Request, @Res() res: Response): Promise<void> {
    return answer(res, async () => {
      const who = caller(req, res);
      const sign = edge();
      const download = req.query.download === "1";
      const ask: Ask = {
        drama: String(req.params.id),
        number: randomBytes(8).toString("hex"),
        life: download ? DOWNLOAD : LIFE,
      };
      const { open, ai_made } = openOf(await read(who, ask));
      const finish = download ? 0 : FINISH;
      const made = makePasses(sign, open, { ...ask, finish, from: startOf(req.query.from) });
      // A download is not renewed on trust: the phone asks again when it is online.
      const renew = download ? null : (tickets()?.seal(SEAL, made.running) ?? null);
      return { ai_made, ...made.answer, renew };
    });
  }

  /**
   * For the time the database is away: a running pass is renewed from its own signature alone, with the same number. No session
   * is read, so the caller sends none. It never reaches past 90 minutes after the last real check, so it needs no other guard.
   */
  @Post(":id/pass/renew")
  renew(@Req() req: Request, @Body() body: unknown, @Res() res: Response): Promise<void> {
    return answer(res, () => {
      const text = body instanceof Object && "renew" in body ? body.renew : "";
      const running = tickets()?.unseal(SEAL, text);
      if (!isRunning(running) || running.drama !== req.params.id)
        throw new Refusal("TICKET_INVALID");
      const passes = renewPasses(edge(), running);
      if (!passes) throw new Refusal("PLAYBACK_UNAVAILABLE", 30);
      return Promise.resolve({ passes });
    });
  }
}
