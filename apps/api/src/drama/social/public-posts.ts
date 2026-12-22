// VD-523: the posts on a channel's page, the same bytes for everybody. A post comes at its time and goes when it is deleted without
// any purge: the edge's rule for "posts" is short enough for both.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { db } from "../../db";
import { missing, Page, publicJson } from "../edge";
import { isId } from "../shared";
import { pageEnd, type Cursor, paged } from "./input";
import { face, FACE, type Face, SHOWN, UNTIL } from "./post-face";

const PAGE = 20;
const PUBLIC = `select ${FACE} from app.posts p
  left join app.dramas d on d.id = p.drama_id and d.state = 'published' and not d.held
  where p.channel_id = $1 and ${SHOWN} and ${UNTIL(PAGE)}`;

async function postsOf(channel: string, from: Cursor): Promise<Page | null> {
  const found = await db().query("select from app.channels where id = $1", [channel]);
  if (found.rowCount !== 1) return null;
  const { rows } = await db().query<Face>(PUBLIC, [channel, ...from]);
  return new Page(
    paged(rows.map(face), PAGE, (post) => post.id),
    { about: [channel] },
  );
}

@Controller("api/v1/public/channels")
export class PublicPostsController {
  @Get(":id/posts")
  async posts(@Req() req: Request, @Res() res: Response): Promise<void> {
    const from = pageEnd(res, req.query.after, "time");
    if (from === null) return;
    const { id } = req.params;
    if (!isId(id)) {
      missing(res);
      return;
    }
    await publicJson(req, res, `posts:${id}:${from.join("_")}`, "posts", () => postsOf(id, from));
  }
}
