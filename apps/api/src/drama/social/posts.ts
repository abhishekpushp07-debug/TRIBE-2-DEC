// VD-523: a creator's posts, with a poll or without. The database judges the text (0034); unlike a comment, a post that
// waits says so to its creator.
import { Body, Controller, Delete, Get, Param, Put, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { plain, signOf } from "@tribe/policy";
import { PostInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { isId } from "../shared";
import { publicJson } from "./edge";
import { caller, cursor, paged, reply, sentBody, written } from "./input";

const PAGE = 20;
const PLACE = "extract(epoch from p.publish_at)::text as place";
const FACE = `p.id, p.body as text, case when d.id is not null then jsonb_build_object('id', d.id, 'title', d.title) end as drama,
    p.choices, p.closes_at, app.poll_votes(p.id)::int[] as votes, p.publish_at, p.edited_at is not null as edited`;
const AFTER =
  "($2::numeric is null or (p.publish_at, p.id) < (to_timestamp($2::float8), $3::uuid))";
const NEWEST = `order by p.publish_at desc, p.id desc limit ${String(PAGE)}`;
const PUBLIC = `select ${FACE}, ${PLACE} from app.posts p
  left join app.dramas d on d.id = p.drama_id and d.state = 'published' and not d.held
  where p.channel_id = $1 and p.state = 'shown' and p.publish_at <= now() and ${AFTER} ${NEWEST}`;
const MINE = `select ${FACE}, p.state, p.reason, ${PLACE} from app.posts p left join app.dramas d on d.id = p.drama_id
  where p.owner_id = $1 and p.state <> 'deleted' and ($4::uuid is null or p.id = $4) and ${AFTER} ${NEWEST}`;
const CHANNEL = "select id from app.channels where owner_id = $1";
const SAVE = `insert into app.posts as p (id, channel_id, owner_id, drama_id, body, plain, reason, choices, closes_at, publish_at)
  values ($1, $2, $3, $4, $5, $6, $7, $8, $9, coalesce($10, now()))
  on conflict (id) do update set drama_id = excluded.drama_id, body = excluded.body, plain = excluded.plain,
    reason = excluded.reason, choices = excluded.choices, closes_at = excluded.closes_at, publish_at = coalesce($10, p.publish_at)`;
const WIPE =
  "update app.posts set state = 'deleted' where id = $1 and owner_id = $2 and state <> 'deleted'";

interface Row {
  id: string;
  place: string;
}
const faces = (rows: Row[]) => paged(rows, PAGE, (post) => post.id);

@Controller("api/v1")
export class PostsController {
  @Get("public/channels/:id/posts")
  posts(
    @Param("id") id: string,
    @Query("after") after: unknown,
    @Res() res: Response,
  ): Promise<void> {
    return publicJson(res, { phone: 5, edge: 20 }, async () => {
      if (!isId(id)) return null;
      const channel = await db().query("select from app.channels where id = $1", [id]);
      if (channel.rowCount !== 1) return null;
      const { rows } = await db().query<Row>(PUBLIC, [id, ...cursor(after, "time")]);
      return faces(rows);
    });
  }

  @Get("creator/posts")
  async mine(@Query("after") after: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const values = [session.accountId, ...cursor(after, "time"), null];
    const { rows } = await withActor(db(), session.ctx, (c) => c.query<Row>(MINE, values));
    reply(res, faces(rows));
  }

  @Put("creator/posts/:id")
  async save(@Param("id") id: string, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    const sent = session && sentBody(res, PostInput, body);
    if (!sent) return;
    const all = [sent.text, ...(sent.choices ?? [])].join(" \n ");
    const text = [sent.text, plain(all), signOf(all)];
    const poll = [sent.choices, sent.closes_at, sent.publish_at];
    const { ctx, accountId } = session;
    const save = withActor(db(), ctx, async (c) => {
      const { rows } = await c.query<{ id: string }>(CHANNEL, [accountId]);
      const [channel] = rows;
      if (!channel) throw Object.assign(new Error("no public name"), { code: "TR035" });
      await c.query(SAVE, [id, channel.id, accountId, sent.drama_id, ...text, ...poll]);
      const saved = await c.query<Row>(MINE, [accountId, null, null, id]);
      return { post: faces(saved.rows).items[0] };
    });
    const saved = await written(res, () => save);
    if (saved) reply(res, saved.post);
  }

  @Delete("creator/posts/:id")
  async wipe(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    if (session === null) return;
    const wiped = await withActor(db(), session.ctx, (c) => c.query(WIPE, [id, session.accountId]));
    reply(res, wiped.rowCount === 1 ? { on: false } : null);
  }
}
