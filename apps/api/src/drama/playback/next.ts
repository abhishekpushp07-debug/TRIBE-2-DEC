// VD-312: what comes after an episode. One answer for everyone, so it holds the address of a free episode only, and of a locked
// one nothing that lies inside its package, whose name stands there sealed. A holder's phone lays the own passes over these cards.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { db } from "../../db";
import { sendProblem } from "../../problem";
import { AWAY, departed } from "../catalogue/pages";
import { missing, Page, publicJson, Snapshots } from "../edge";
import { isId } from "../shared";
import { freePlay, sealFolder } from "./play";

const CARDS = 5;
const NUMBER = /^(?:0|[1-9]\d{0,3})$/u;

interface Card {
  id: string;
  number: number;
  season: number;
  title: string;
  duration_ms: number | null;
  /** The qualities, named by their width, with the megabytes (millions of bytes) that a minute of each takes, sound included. */
  sizes: { w: number; mb_minute: number }[];
  /** The languages that are really there: none for a silent episode. */
  sound: string[];
  captions: string[];
  /** The package of the finished file. It leaves this server inside a free address or sealed, never as it is. */
  folder: string | null;
  /** What only a free episode shows: the first picture in the package. Null: the episode is behind the lock. */
  open: { poster: string | null } | null;
}
interface Drama {
  rating: string;
  completed: boolean;
}
interface Found extends Drama {
  channel: string;
  /** The next release, when the answer changes by itself. */
  until: Date | null;
  episodes: Card[];
}
/** What the media line wrote about the file (VD-212): the bytes of each quality are those of its stored segments. */
const ABOUT = `m.duration_ms,
  coalesce((select json_agg(json_build_object('w', r -> 'w', 'mb_minute', round((r ->> 'bytes')::numeric * 60 / m.duration_ms / 1000, 3)) order by (r ->> 'w')::int)
    from jsonb_array_elements(m.manifest -> 'renditions') r), '[]') as sizes,
  case when (m.manifest ->> 'silent')::boolean is false then json_build_array(d.language) else '[]' end as sound,
  coalesce(m.manifest -> 'captions', '[]') as captions`;
/** Read without an account: row security shows only what a guest may see, and the conditions say it once more. */
const SHOWN = `app.dramas d join app.channels c on c.id = d.channel_id and c.state = 'active'
  where d.id = $1 and d.state = 'published' and not d.held`;
const OUT = "e.drama_id = d.id and e.state = 'published' and not e.held";
const NEXT = `
  select d.channel_id as channel, d.rating, d.completed, app.next_release(d.id) as until, (select coalesce(json_agg(card), '[]') from (
      select e.id, e.number, e.season, e.title, ${ABOUT}, m.package as folder,
        case when e.number <= d.free_episodes then json_build_object('poster', m.manifest -> 'posters' ->> 0) end as open
      from app.episodes e left join app.media_assets m on m.id = e.media_id and m.state = 'ready'
      where ${OUT} and e.number > $2 order by e.number limit ${CARDS}) card) as episodes
  from ${SHOWN}`;

const answerOf = ({ rating, completed }: Drama, episodes: object[]) => ({
  episodes,
  completed,
  age_step: rating === "UA16",
});
async function nextCards(drama: string, after: number): Promise<Page | null> {
  const { rows } = await db().query<Found>(NEXT, [drama, after]);
  const [found] = rows;
  if (!found) return departed(AWAY, drama);
  const episodes = found.episodes.map(({ open, folder, ...card }) => {
    if (!open) return { ...card, free: false, poster: null, sealed: sealFolder(drama, folder) };
    const play = folder === null ? null : freePlay(drama, folder, found.rating);
    return { ...card, free: true, ...open, play };
  });
  const { channel, until } = found;
  return new Page(answerOf(found, episodes), { about: [drama, channel], until });
}

/** Where a drama ends, and the answer from there on. */
interface End {
  last: number;
  answer: object;
}
const isEnd = (value: unknown): value is End => value instanceof Object && "last" in value;
const LAST = `select d.rating, d.completed, (select coalesce(max(e.number), 0) from app.episodes e where ${OUT}) as last from ${SHOWN}`;
/** One small copy for each drama: a number behind the end is answered from it, so it costs no read. */
const ends = new Snapshots(2_000);
async function endOf(drama: string): Promise<End | null> {
  const { bytes } = await ends.get(drama, async () => {
    const { rows } = await db().query<Drama & { last: number }>(LAST, [drama]);
    return rows[0] ? { last: rows[0].last, answer: answerOf(rows[0], []) } : null;
  });
  const end: unknown = JSON.parse(bytes.toString());
  return isEnd(end) ? end : null;
}

@Controller("api/v1/public/dramas")
export class NextController {
  @Get(":id/next")
  async next(@Req() req: Request, @Res() res: Response): Promise<void> {
    const { id } = req.params;
    const { after = "0" } = req.query;
    if (!isId(id)) {
      missing(res);
      return;
    }
    if (typeof after !== "string" || !NUMBER.test(after)) {
      sendProblem(res, "VALIDATION_FAILED", { issues: [{ path: "after", code: "invalid" }] });
      return;
    }
    const number = Number(after);
    const end = await endOf(id);
    if (end && number > end.last) {
      // "no-store" as from every private route: the edge keeps a copy for each number up to the last, and none for the rest.
      res.status(200).json(end.answer);
      return;
    }
    await publicJson(req, res, `next:${id}:${number}`, "episodes", () => nextCards(id, number));
  }
}
