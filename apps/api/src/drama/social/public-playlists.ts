// VD-513: the public side of playlists. A public list stands on its owner's channel; an unlisted one opens by its code only.
import { Controller, Get, Param, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { db, withoutActor } from "../../db";
import { Page, missing, publicJson } from "../edge";
import { isId } from "../shared";
import { type Cover, LISTED, covers, pictures } from "./cards";
import { pageEnd } from "./input";
import { publicPage } from "./playlist-page";

const CODE = /^[0-9a-f]{32}$/u;
const ON_CHANNEL = `select p.title, p.code, (select count(*)::int from app.playlist_items i where i.playlist_id = p.id) as size, ${covers(LISTED)} as covers
  from app.playlists p join app.channels c on c.owner_id = p.owner_id and c.state = 'active'
  where c.id = $1 and p.visibility = 'public' order by p.created_at desc, p.id`;

async function onChannel(id: string): Promise<Page> {
  const { rows } = await db().query<{ covers: Cover[] }>(ON_CHANNEL, [id]);
  const items = rows.map((list) => ({ ...list, covers: pictures(list.covers) }));
  const shown = rows.flatMap((list) => list.covers.map((cover) => cover.drama_id));
  return new Page({ items }, { about: [id, ...shown] });
}

@Controller("api/v1/public")
export class PublicPlaylistsController {
  @Get("playlists/:code")
  async read(
    @Param("code") code: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    if (!CODE.test(code)) {
      missing(res);
      return;
    }
    const after = pageEnd(res, req.query.after, "place");
    if (!after) return;
    const key = `playlist:${code}:${after.join("_")}`;
    await publicJson(req, res, key, "playlists", () =>
      withoutActor(db(), (c) => publicPage(c, code, after)),
    );
  }

  @Get("channels/:id/playlists")
  async onChannel(
    @Param("id") id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    if (isId(id)) await publicJson(req, res, `playlists:${id}`, "playlists", () => onChannel(id));
    else missing(res);
  }
}
