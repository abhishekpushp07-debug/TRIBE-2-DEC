// VD-523: a creator's posts, with a poll or without. The database judges the text (0034) and holds a post back until its pictures
// have passed too (0150); unlike a comment, a post that waits says so to its creator.
import { Body, Controller, Delete, Get, Param, Put, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { plain, signOf } from "@tribe/policy";
import { PostInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { pageEnd, caller, paged, reply, sentBody, written } from "./input";
import { face, FACE, type Face, UNTIL } from "./post-face";
import { keepPictures, ownPicture } from "./post-pictures";

const PAGE = 20;
/** Staff's hold comes before everything else: what it says is in the creator's notices. */
const MINE = `select ${FACE}, case when p.held then 'hidden' when p.state = 'shown' and not w.ready then 'held' else p.state end as state,
    case when p.held then null when p.state = 'shown' and not w.ready then 'PICTURE' else p.reason end as reason
  from app.posts p left join app.dramas d on d.id = p.drama_id cross join lateral (select app.pictures_ready(p.id, p.pictures) as ready) w
  where p.owner_id = $1 and p.state <> 'deleted' and ($4::uuid is null or p.id = $4) and ${UNTIL(PAGE)}`;
const CHANNEL = "select id from app.channels where owner_id = $1";
const SAVE = `insert into app.posts as p (id, channel_id, owner_id, drama_id, body, plain, reason, choices, closes_at, publish_at, pictures)
  values ($1, $2, $3, $4, $5, $6, $7, $8, $9, coalesce($10, now()), $11)
  on conflict (id) do update set drama_id = excluded.drama_id, body = excluded.body, plain = excluded.plain, reason = excluded.reason,
    choices = excluded.choices, closes_at = excluded.closes_at, publish_at = coalesce($10, p.publish_at), pictures = excluded.pictures`;
const WIPE =
  "update app.posts set state = 'deleted' where id = $1 and owner_id = $2 and state <> 'deleted'";

const own = (row: Face) => ({
  ...face(row),
  pictures: row.pictures.map((one) => ownPicture(row.id, one)),
});
const ownPage = (rows: Face[]) => paged(rows.map(own), PAGE, (post) => post.id);

@Controller("api/v1/creator/posts")
export class PostsController {
  @Get()
  async mine(@Query("after") key: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    const from = session && pageEnd(res, key, "time");
    if (!from) return;
    const values = [session.accountId, ...from, null];
    const { rows } = await withActor(db(), session.ctx, (c) => c.query<Face>(MINE, values));
    reply(res, ownPage(rows));
  }

  @Put(":id")
  async save(@Param("id") id: string, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    const sent = session && sentBody(res, PostInput, body);
    if (!sent) return;
    const all = [sent.text, ...(sent.choices ?? [])].join(" \n ");
    const text = [sent.text, plain(all), signOf(all)];
    const rest = [sent.choices, sent.closes_at, sent.publish_at, sent.pictures.map((p) => p.id)];
    const { ctx, accountId } = session;
    const save = withActor(db(), ctx, async (c) => {
      const { rows } = await c.query<{ id: string }>(CHANNEL, [accountId]);
      const [channel] = rows;
      if (!channel) throw Object.assign(new Error("no public name"), { code: "TR035" });
      await c.query(SAVE, [id, channel.id, accountId, sent.drama_id, ...text, ...rest]);
      await keepPictures(c, { post: id, owner: accountId }, sent.pictures);
      const saved = await c.query<Face>(MINE, [accountId, null, null, id]);
      return { post: ownPage(saved.rows).items[0] };
    });
    const saved = await written(res, () => save);
    if (saved) reply(res, saved.post);
  }

  @Delete(":id")
  async wipe(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    if (session === null) return;
    const wiped = await withActor(db(), session.ctx, (c) => c.query(WIPE, [id, session.accountId]));
    reply(res, wiped.rowCount === 1 ? { on: false } : null);
  }
}
