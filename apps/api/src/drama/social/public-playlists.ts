// VD-513: the public side of playlists. A public list stands on its owner's channel; an unlisted one opens by its code only.
import { Controller, Get, Param, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { db, withoutActor } from "../../db";
import { isId } from "../shared";
import { publicJson } from "./edge";
import { cursor } from "./input";
import { ITEMS, shelfPage } from "./lists";

const CODE = /^[0-9a-f]{32}$/u;
const RULE = { phone: 5, edge: 20 }; // a list that closes is closed for everyone within a minute
const ON_CHANNEL = `select p.title, p.code from app.playlists p join app.channels c on c.owner_id = p.owner_id
  where c.id = $1 and c.state = 'active' and p.visibility = 'public' order by p.created_at desc, p.id`;

@Controller("api/v1/public")
export class PublicPlaylistsController {
  @Get("playlists/:code")
  read(
    @Param("code") code: string,
    @Query("after") after: unknown,
    @Res() res: Response,
  ): Promise<void> {
    return publicJson(res, RULE, async () => {
      if (!CODE.test(code)) return null;
      return withoutActor(db(), async (c) => {
        await c.query("select set_config('try.list_code', $1, true)", [code]);
        const found = await c.query<{ id: string; title: string }>(
          "select id, title from app.playlists where code = $1",
          [code],
        );
        const [list] = found.rows;
        if (!list) return null;
        const read = { key: list.id, after: cursor(after, "place"), present: true };
        return { title: list.title, ...(await shelfPage(c, ITEMS, read)) };
      });
    });
  }

  @Get("channels/:id/playlists")
  onChannel(@Param("id") id: string, @Res() res: Response): Promise<void> {
    return publicJson(res, RULE, async () => {
      if (!isId(id)) return null;
      const lists = await db().query<{ title: string; code: string }>(ON_CHANNEL, [id]);
      return { items: lists.rows };
    });
  }
}
