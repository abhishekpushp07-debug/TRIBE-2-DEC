// VD-522: a share under a link id the phone made, so it works offline. No answer says who shared.
import { Body, Controller, Get, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { ShareInput } from "@tribe/validators";
import { db, withoutActor } from "../../db";
import { publicJson } from "./edge";
import { reply, sentBody, written } from "./input";
import { addressOf, viewersOf } from "./viewer";

const isLink = (value: string) => ShareInput.shape.link.safeParse(value).success;
const SHARE = "select app.share($1, $2, $3, $4)";
const LEADS = `select d.id as drama_id, null as episode_id from app.dramas d
    where d.id = app.link_target($1) and d.state = 'published' and not d.held
  union all select e.drama_id, e.id from app.episodes e join app.dramas d on d.id = e.drama_id
    where e.id = app.link_target($1) and e.state = 'published' and not e.held and d.state = 'published' and not d.held`;

@Controller("api/v1")
export class ShareController {
  @Post("viewer/share")
  async share(@Req() req: Request, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const viewers = viewersOf(res);
    const sent = viewers && sentBody(res, ShareInput, body);
    if (!sent) return;
    const values = [viewers, sent.target, sent.link, addressOf(req)];
    const done = await written(res, () => withoutActor(db(), (c) => c.query(SHARE, values)));
    if (done) reply(res, { link: sent.link });
  }

  @Get("public/links/:link")
  leads(@Param("link") link: string, @Res() res: Response): Promise<void> {
    return publicJson(res, { phone: 20, edge: 60 }, async () => {
      if (!isLink(link)) return null;
      const { rows } = await db().query<{ drama_id: string }>(LEADS, [link]);
      return rows[0] ?? null;
    });
  }
}
