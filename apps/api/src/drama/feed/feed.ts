// VD-401, VD-423 (plan 07): one page of one shared list, the same bytes for everyone. The worker decided the order; this
// read only leaves out what may no longer be shown, so a takedown or a higher rating never waits for a new list.
import { Controller, Get, Req, Res } from "@nestjs/common";
import { FeedQuery, validate } from "@tribe/validators";
import type { Request, Response } from "express";
import { db } from "../../db";
import { sendProblem } from "../../problem";
import { Page, publicJson } from "../edge";
import { type Play, freePlay } from "../playback/play";

const CARDS = 20;

const file = (id: string) =>
  `(select json_build_object('package', m.package, 'manifest', m.manifest) from app.media_assets m where m.id = ${id})`;
/**
 * $1 the list, $2 its language, $3 its genre or '', $4 the version the reader is in or null, $5 and $6 the first and last
 * place. A version that is gone is answered from the newest one. A UA16 drama's episode has no package here (ruling 3).
 */
export const PAGE = `
  with list as (
    select l.version, l.dramas from app.feed_lists l where l.kind = $1 and l.language = $2 and l.genre = $3
    order by l.version = $4 desc nulls last, l.version desc limit 1)
  select list.version, cardinality(list.dramas) as total, (
    select coalesce(json_agg(to_jsonb(card) - 'place' order by card.place), '[]') from (
      select spot.place, d.id, d.title, d.language, d.genres, d.rating, d.ai_made, d.completed, d.published_at,
        json_build_object('id', c.id, 'handle', h.handle, 'name', c.name) as channel, ${file("e.cover_id")} as cover,
        json_build_object('id', e.episode_id, 'number', 1, 'duration_ms', v.duration_ms, 'poster', v.manifest ->> 'card',
          'package', case when e.rating <> 'UA16' then v.package end) as episode
      from unnest(list.dramas[$5:$6]) with ordinality as spot (id, place)
      join app.eligible_dramas e on e.id = spot.id and (e.rating = 'UA16') = ($1 = 'ua16')
      join app.dramas d on d.id = e.id
      join app.channels c on c.id = e.channel_id
      join app.handles h on h.channel_id = c.id and h.current
      join app.media_assets v on v.id = e.media_id) card) as dramas
  from list`;

interface File {
  package: string;
  manifest: unknown;
}
interface Card {
  id: string;
  channel: { id: string };
  cover: File;
  episode: { package: string | null };
}
interface List {
  version: number;
  total: number;
  dramas: Card[];
}
const played = (drama: string, pack: string | null): Play | null =>
  pack === null ? null : freePlay(drama, pack);
function shown({ cover, episode, ...card }: Card): object {
  const { package: pack, ...first } = episode;
  return {
    ...card,
    cover: { manifest: cover.manifest, play: played(card.id, cover.package) },
    episode: { ...first, play: played(card.id, pack) },
  };
}

/**
 * VD-404.03: of every 20 places of the feed these 3 belong to dramas that still need their first shows. The phone fills them
 * from the list "trial" of the language, in its viewer's own order, so this page stays one answer for everyone.
 */
const TRIAL = { places: [4, 9, 16], of: 20 };

/** A list nobody has built yet is an empty one: version 0, and its end. */
const NONE: List = { version: 0, total: 0, dramas: [] };

async function feedPage({ list, language, genre, version, page }: FeedQuery): Promise<Page> {
  const last = page * CARDS;
  const values = [list, language, genre ?? "", version ?? null, last - CARDS + 1, last];
  const { rows } = await db().query<List>(PAGE, values);
  const found = rows[0] ?? NONE;
  const body = {
    version: found.version,
    total: found.total,
    next: last < found.total ? page + 1 : null,
    trial: list === "feed" ? TRIAL : null,
    dramas: found.dramas.map(shown),
  };
  // A change of a drama or its channel drops this process's copy at once.
  const about = found.dramas.flatMap(({ id, channel }) => [id, channel.id]);
  return new Page(body, { about });
}

@Controller("api/v1/public")
export class FeedController {
  @Get("feed")
  async page(@Req() req: Request, @Res() res: Response): Promise<void> {
    const asked = validate(FeedQuery, req.query);
    if (!asked.ok) {
      sendProblem(res, "VALIDATION_FAILED", { issues: asked.issues });
      return;
    }
    const { list, language, genre = "", version = "", page } = asked.value;
    const key = ["feed", list, language, genre, version, page].join(":");
    await publicJson(req, res, key, "feed", () => feedPage(asked.value));
  }
}
