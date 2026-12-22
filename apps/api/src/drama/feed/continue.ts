// VD-408 (plan 07): "continue watching": one card per drama, at the place its viewer left or at the start of the next episode.
// Read from the key of the watch table alone. A guest has the same row from his phone.
import { Controller, Delete, Get, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { Refused, pathId, signed } from "../catalogue/reply";
import { coverPlay, freePlay } from "../playback/play";
import { isId } from "../shared";
import { asMember } from "./member";

const PAGE = 20;
/** SQL: the place w in the episode e says that it was seen, for 30 seconds or half of it. */
export const SEEN = `(w.finished or w.position_ms >= 30000
  or w.position_ms * 2 >= (select m.duration_ms from app.media_assets m where m.id = e.media_id))`;
/**
 * $1 is the viewer, $2 and $3 the card before this page. An episode that was not seen neither makes a card nor moves one. A
 * finished episode gives way to the next; a drama without a next one has no card until one is released, and then stands in
 * front. What is held has no card, and its place is kept.
 */
const ROW = `
with mine as materialized (
    select distinct on (e.drama_id) e.drama_id, e.number, w.position_ms, w.finished, w.seq
    from app.viewer_places w join app.episodes e on e.id = w.episode_id
    where w.viewer_id = $1 and ${SEEN}
    order by e.drama_id, w.seq desc),
  cards as (
    select m.drama_id, n.id, n.number, n.media_id, case when m.finished then 0 else m.position_ms end as position_ms,
      greatest(m.seq, case when m.finished then floor(extract(epoch from n.published_at) * 1000)::bigint end) as at
    from mine m cross join lateral (
      select e.id, e.number, e.media_id, e.published_at from app.episodes e join app.dramas d on d.id = e.drama_id and d.state = 'published' and not d.held
      where e.drama_id = m.drama_id and e.number = m.number + m.finished::integer and e.state = 'published' and not e.held limit 1) n -- by its key
    where not exists (select from app.continue_removed r where r.account_id = $1 and r.drama_id = m.drama_id and r.seq >= m.seq)),
  page as (select * from cards where (at, drama_id) < ($2::bigint, $3::uuid) order by at desc, drama_id desc limit ${PAGE + 1})
select p.at, json_build_object('id', d.id, 'title', d.title, 'language', d.language, 'rating', d.rating) as drama,
  json_build_object('package', c.package, 'manifest', c.manifest) as cover,
  json_build_object('id', p.id, 'number', p.number, 'position_ms', p.position_ms, 'duration_ms', v.duration_ms, 'poster', v.manifest ->> 'card',
    'of', greatest(p.number, coalesce(d.planned_episodes, (select count(*) from app.episodes e where e.drama_id = d.id and e.state = 'published' and not e.held)))) as episode,
  case when p.number <= d.free_episodes then 'free' else app.episode_access(p.id) end as access, v.package
from page p join app.dramas d on d.id = p.drama_id
left join app.media_assets c on c.id = d.cover_id and c.state = 'ready' left join app.media_assets v on v.id = p.media_id
order by p.at desc, p.drama_id desc`;

interface Row {
  at: string;
  drama: { id: string; rating: string };
  cover: { package: string | null; manifest: unknown };
  episode: object;
  access: "free" | "granted" | "locked";
  package: string | null;
}
/** Only a free episode has its address here; the pass for a granted one is asked for when it is played (VD-302). */
function card({ at, drama, cover, episode, access, package: pack }: Row): object {
  // Who has a place in a UA16 drama has done the age step, and nobody else reads this row: its picture shows.
  const picture = cover.package === null ? null : coverPlay(drama.id, cover.package, null);
  return {
    drama: {
      ...drama,
      cover: { manifest: cover.manifest, play: picture },
    },
    episode: {
      ...episode,
      locked: access === "locked",
      play: access === "free" && pack !== null ? freePlay(drama.id, pack, drama.rating) : null,
    },
    at: new Date(Number(at)).toISOString(),
  };
}

const CURSOR = /^(\d{1,16})-([0-9a-f-]{36})$/u;
const START = ["9223372036854775807", "ffffffff-ffff-ffff-ffff-ffffffffffff"];
function cursorOf(before: unknown): readonly string[] {
  if (before === undefined) return START;
  const [, at = "", id] = CURSOR.exec(typeof before === "string" ? before : "") ?? [];
  if (!isId(id)) throw new Refused("VALIDATION_FAILED");
  return [at, id];
}

/** Away until a newer place is written, whichever phone writes it. Nothing watched: nothing to take away. */
const REMOVE = `insert into app.continue_removed as r (account_id, drama_id, seq)
  select $1, e.drama_id, max(w.seq) from app.episodes e join app.viewer_places w on w.viewer_id = $1 and w.episode_id = e.id
  where e.drama_id = $2 group by e.drama_id
  on conflict (account_id, drama_id) do update set seq = excluded.seq where excluded.seq > r.seq`;

@Controller("api/v1/me/continue")
export class ContinueController {
  @Get()
  async row(@Query("before") before: unknown, @Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      const values = [me.accountId, ...cursorOf(before)];
      const { rows } = await asMember(me, (c) => c.query<Row>(ROW, values));
      const page = rows.slice(0, PAGE);
      const last = rows.length > PAGE ? page.at(-1) : undefined;
      const next = last ? `${last.at}-${last.drama.id}` : null;
      res.status(200).json({ items: page.map(card), next });
    });
  }

  @Delete(":id")
  async remove(@Req() req: Request, @Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      await asMember(me, (c) => c.query(REMOVE, [me.accountId, pathId(req)]));
      res.status(200).json({ removed: true });
    });
  }
}
