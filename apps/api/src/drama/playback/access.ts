// Who may play the locked episodes of a drama (VD-303, VD-321). The access check, the note of the pass's number and the code of
// the play are one statement, so nothing is given that is not noted.
import type { ErrorCode } from "@tribe/policy";
import { isId } from "../shared";
import { Refusal } from "../watch/answer";
import { asViewer, type Caller } from "../watch/ticket";
import { placeForDownloads } from "./downloads";
import { codes } from "./mark";
import { FINISH, HARD, type Open } from "./play";

/** `closed` is the refusal when no episode is open, `mark` the code of this play when a locked one is. */
type Row = { refusal: ErrorCode | null; closed: ErrorCode; mark: string | null } & (
  Open | { id: null; whole: number | null }
);
// Row security shows the drama to everyone while it is public and to its owner always; that of a stopped channel plays for its
// owner alone, a held or removed one for nobody. The owner and an endless grant are open until Infinity. A UA16 drama has no
// public address, so its free episodes come from here too, for guests as well, once the device has done the age step ($2). A cut
// closes what the grant opened, never a free episode. Only a pass that opens a locked episode is noted: a line may name it.
const ACCESS = `
  with cut as (select exists (select from app.pass_blocks where viewer_id in ((select app.me()), (select app.viewer_id())) and (drama_id is null or drama_id = $1) and until > now()) as yes),
    g as (select episode_id, coalesce(valid_until, 'infinity') as until from app.grants
      where drama_id = $1 and account_id = (select app.me()) and revoked_at is null and (valid_until is null or valid_until > now()) and not (select yes from cut)),
    d as (select *, case when mine and not (select yes from cut) then 'infinity' else (select max(until) from g where episode_id is null) end as whole
      from (select id, free_episodes, coalesce(rating = 'UA16', false) as grown_only, coalesce(owner_id = (select app.me()), false) as mine from app.dramas
        where id = $1 and not held and state <> 'removed'
          and (owner_id = (select app.me()) or exists (select from app.channels c where c.id = channel_id and c.state = 'active'))) x),
    answer as (select case when $4::uuid is not null and not exists (select from app.sessions where id = $4 and revoked_at is null) then 'SESSION_EXPIRED'
      when d.grown_only and not d.mine and not $2 then 'AGE_CHECK_REQUIRED'
      when d.grown_only then null
      when (select yes from cut) then 'FORBIDDEN'
      when (select app.me()) is null then 'NOT_AUTHENTICATED'
      when d.whole is null and not exists (select from g) then 'EPISODE_LOCKED' end as refusal,
    d.whole, e.id, e.number, m.package, d.grown_only and e.number <= d.free_episodes as free, (select max(until) from g where g.episode_id = e.id) as one
  from d left join (app.episodes e join app.media_assets m on m.id = e.media_id and m.state = 'ready')
    on e.drama_id = d.id and not e.held and e.state <> 'removed'),
    note as (insert into app.passes (day, number, viewer_id, drama_id, session_id, ends_at, download)
      select (ends at time zone 'Asia/Kolkata')::date, $3, coalesce((select app.me()), (select app.viewer_id())), $1, $4, ends, $7
      from (select least(now() + make_interval(secs => $5), max(greatest(whole, one)) + interval '${FINISH} seconds') + interval '1 minute' as ends
        from answer where refusal is null having max(greatest(whole, one)) is not null) t
      returning app.mark_play($1, $4, $6) as mark)
  select refusal, case when (select yes from cut) then 'FORBIDDEN' else 'EPISODE_LOCKED' end as closed, extract(epoch from whole)::float8 as whole, id, number, package,
    extract(epoch from case when free then 'infinity' else one end)::float8 as single, (select mark from note) as mark from answer order by number`;

// A cut, a sign-out and a revoke take the same lock (0024) before they list the passes that are out: taken here in a statement of
// its own, the check below sees them, or they see the pass. A download takes it alone, so that two phones never count at once.
const LOCK = "select pg_advisory_xact_lock_shared(24, app.pass_lock($1))";
const LOCK_ALONE = "select pg_advisory_xact_lock(24, app.pass_lock($1))";

export interface Granted {
  open: Open[];
  mark: string | null;
}
const isOpen = (r: Row): r is Extract<Row, Open> =>
  r.id !== null && (r.whole !== null || r.single !== null);
function openOf(rows: readonly Row[]): Open[] {
  const [first] = rows;
  if (!first) throw new Refusal("NOT_FOUND");
  if (first.refusal) throw new Refusal(first.refusal);
  const open = rows.filter(isOpen);
  if (open.length === 0) throw new Refusal(first.closed);
  return open;
}

export interface Ask {
  drama: string;
  number: string;
  life: number;
  /** Null: to watch now. Else a download, and the phone that gives up its place for it, or "". */
  instead: string | null;
}
/** What this caller may play, noted under `number`; a refusal when that is nothing. */
export async function granted(
  who: Caller,
  { drama, number, life, instead }: Ask,
): Promise<Granted> {
  if (!isId(drama)) throw new Refusal("NOT_FOUND");
  const session = who.session?.sessionId ?? null;
  const longest = Math.max(life, HARD); // how far a renewal can reach
  const values = [drama, who.grown, number, session, longest, codes(), instead !== null];
  return asViewer(who, async (c) => {
    await c.query(instead === null ? LOCK : LOCK_ALONE, [who.viewer]);
    const { rows } = await c.query<Row>(ACCESS, values);
    const open = openOf(rows);
    if (instead !== null) await placeForDownloads(c, { session, instead });
    return { open, mark: rows[0]?.mark ?? null };
  });
}
