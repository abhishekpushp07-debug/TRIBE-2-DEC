// VD-108 (plan 07): the pages everyone sees. Each is one statement as app_user with no actor, so row security shows it
// only what a guest may see, and each member is named here: a new column never reaches the public by itself.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { db } from "../../db";
import { sendProblem } from "../../problem";
import { missing, publicJson } from "../edge";
import { type Play, freePlay } from "../playback/play";

const PAGE = 30;
const HANDLE = /^[a-z][a-z0-9_]{2,29}$/u;
/** Where the page before ended: the release time in microseconds and the id of its last drama. */
const CURSOR = /^(\d{1,16})\.([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/u;

type Nullable<T> = T | null;
/** A finished picture or video whose package is public. */
interface File {
  package: string;
  manifest: unknown;
}
interface Shown {
  manifest: unknown;
  play: Play | null;
}
const shown = (drama: string, file: Nullable<File>): Nullable<Shown> =>
  file && { manifest: file.manifest, play: freePlay(drama, file.package) };

interface DramaCard {
  id: string;
  title: string;
  language: string;
  genres: string[];
  rating: string;
  ai_made: boolean;
  completed: boolean;
  published_at: string;
  cover: Nullable<File>;
  cursor: string;
}
interface ChannelPage {
  id: string;
  handle: string;
  name: string;
  bio: string;
  drama_count: number;
  dramas: DramaCard[];
}
/** $1 is any handle the channel ever had; $2 and $3 are the last drama of the page before. */
const CHANNEL = `
  select c.id, now.handle, c.name, c.bio,
    (select count(*)::int from app.dramas d where d.channel_id = c.id and d.state = 'published' and not d.held) as drama_count,
    (select coalesce(json_agg(card), '[]') from (
      select d.id, d.title, d.language, d.genres, d.rating, d.ai_made, d.completed, d.published_at,
        (extract(epoch from d.published_at) * 1000000)::bigint || '.' || d.id as cursor,
        (select json_build_object('package', m.package, 'manifest', m.manifest)
          from app.media_assets m where m.id = d.cover_id and m.state = 'ready') as cover
      from app.dramas d
      where d.channel_id = c.id and d.state = 'published' and not d.held
        and ($2::bigint is null or (d.published_at, d.id) < (timestamptz 'epoch' + $2::bigint * interval '1 microsecond', $3::uuid))
      order by d.published_at desc, d.id desc limit ${PAGE + 1}) card) as dramas
  from app.handles h
  join app.channels c on c.id = h.channel_id and c.state = 'active'
  join app.handles now on now.channel_id = c.id and now.current
  where h.handle = $1`;

async function channelPage(handle: string, after: readonly string[]): Promise<object | null> {
  const [, at = null, id = null] = after;
  const found = await db().query<ChannelPage>(CHANNEL, [handle, at, id]);
  const page = found.rows[0];
  if (!page) return null;
  const dramas = page.dramas.slice(0, PAGE);
  const last = page.dramas.length > PAGE ? dramas.at(-1) : undefined;
  return {
    ...page,
    dramas: dramas.map(({ cursor: _, cover, ...card }) => ({
      ...card,
      cover: shown(card.id, cover),
    })),
    next: last?.cursor ?? null,
  };
}

@Controller("api/v1/public")
export class PublicController {
  @Get("channels/:handle")
  channel(@Req() req: Request, @Res() res: Response): void | Promise<void> {
    const handle = String(req.params.handle).toLowerCase();
    if (!HANDLE.test(handle)) {
      missing(res);
      return;
    }
    const { after = "" } = req.query;
    const cursor = after === "" ? [] : CURSOR.exec(typeof after === "string" ? after : "-");
    if (!cursor) {
      sendProblem(res, "VALIDATION_FAILED", { issues: [{ path: "after", code: "invalid" }] });
      return;
    }
    const key = `channel:${handle}:${cursor.at(0) ?? ""}`;
    return publicJson(req, res, key, "channel", () => channelPage(handle, cursor));
  }
}
