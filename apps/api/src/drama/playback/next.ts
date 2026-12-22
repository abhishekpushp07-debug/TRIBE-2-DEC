// VD-312: what comes after an episode. One answer for everyone, so it holds the address of a free episode only, and of a locked
// one neither the package nor anything that lies inside it. A holder's phone lays the own passes over these cards.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { db } from "../../db";
import { sendProblem } from "../../problem";
import { missing, Page, publicJson } from "../edge";
import { MARKED, isId } from "../shared";
import { type Counts, WALL, wall } from "../wall";
import { freePlay } from "./play";

const CARDS = 5;
/** Episode numbers end at 500 (0017), so every higher number asks for the same empty end. */
const LAST = 500;
const NUMBER = /^(?:0|[1-9]\d{0,3})$/u;

/** What lies inside the package of a free episode. */
interface Inside {
  package: string | null;
  poster: string | null;
}
interface Card {
  id: string;
  number: number;
  season: number;
  title: string;
  duration_ms: number | null;
  /** Null: the episode is behind the lock. */
  inside: Inside | null;
}
interface Found {
  channel: string;
  rating: string;
  completed: boolean;
  episodes: Card[];
  wall: Counts;
}
/** Read without an account: row security shows only what a guest may see, and the conditions say it once more. */
const NEXT = `
  select d.channel_id as channel, d.rating, k.word = 'complete' as completed, ${WALL} as wall, (select coalesce(json_agg(card), '[]') from (
      select e.id, e.number, e.season, e.title, m.duration_ms,
        case when e.number <= d.free_episodes then json_build_object('package', m.package, 'poster', m.manifest ->> 'card') end as inside
      from app.episodes e left join app.media_assets m on m.id = e.media_id and m.state = 'ready'
      where e.drama_id = d.id and e.number > $2 and e.state = 'published' and not e.held
      order by e.number limit ${CARDS}) card) as episodes
  from app.dramas d join app.channels c on c.id = d.channel_id and c.state = 'active' ${MARKED}
  where d.id = $1 and d.state = 'published' and not d.held`;

async function nextCards(drama: string, after: number): Promise<Page | null> {
  const { rows } = await db().query<Found>(NEXT, [drama, after]);
  const [found] = rows;
  if (!found) return null;
  const { channel, rating, completed } = found;
  const episodes = found.episodes.map(({ inside, ...card }) => {
    if (!inside) return { ...card, free: false, poster: null };
    const play = inside.package === null ? null : freePlay(drama, inside.package, rating);
    return { ...card, free: true, poster: inside.poster, play };
  });
  const about = [drama, channel];
  const said = { episodes, completed, age_step: rating === "UA16", wall: wall(found.wall) };
  return new Page(said, { about });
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
    const number = Math.min(Number(after), LAST);
    await publicJson(req, res, `next:${id}:${number}`, "episodes", () => nextCards(id, number));
  }
}
