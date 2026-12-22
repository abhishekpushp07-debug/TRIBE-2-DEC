// VD-514, VD-516: the writer's side of comments. The database judges the text (0144); a held comment looks to its writer
// like any other, so no answer here says that it waits.
import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import type { PoolClient } from "pg";
import { loadConfig, plain, signOf } from "@tribe/policy";
import { CommentEdit, CommentInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { caller, reply, sentBody, written } from "./input";

interface Mine {
  id: string;
  text: string;
}
const FACE = "id, parent_id, body as text, edited_at is not null as edited, created_at";
const POST = `insert into app.comments (id, episode_id, account_id, parent_id, body, plain, reason)
  values ($1, $2, $3, $4, $5, $6, $7)
  on conflict (id) do nothing`;
const EDIT = `update app.comments set body = $3, plain = $4, reason = $5 where id = $1 and account_id = $2 and state <> 'deleted' and body <> $3`;
const WIPE = `update app.comments set state = 'deleted' where id = $1 and account_id = $2 and state <> 'deleted'`;
const ONE = `select ${FACE} from app.comments where id = $1 and account_id = $2`;
const ON_EPISODE = `select ${FACE} from app.comments where account_id = $1 and episode_id = $2 and state <> 'deleted'
  order by created_at desc limit 100`;
const LIKED = `select m.target_id as id from app.marks m join app.comments c on c.id = m.target_id
  where m.account_id = $1 and m.kind = 'like' and c.episode_id = $2 limit 500`;
// The page is the same for everyone, so my own phone leaves out the people I blocked (VD-518.13).
const BLOCKED = `select c.id from app.comments c join app.blocks b on b.account_id = c.account_id and b.owner_id = $1
  where c.episode_id = $2 and c.state = 'shown' order by c.created_at desc limit 500`;

/** What the database judges a text by. A link to our own short page is no sign. */
const judged = (text: string) =>
  [plain(text), signOf(text, loadConfig("api").SHARE_BASE_URL)] as const;
async function mine(c: PoolClient, id: string, me: string): Promise<Mine | undefined> {
  const { rows } = await c.query<Mine>(ONE, [id, me]);
  return rows[0];
}

@Controller("api/v1")
export class CommentsController {
  @Post("episodes/:id/comments")
  async post(@Param("id") id: string, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    const sent = session && sentBody(res, CommentInput, body);
    if (!sent) return;
    const me = session.accountId;
    const saved = await written(res, () =>
      withActor(db(), session.ctx, async (c) => {
        const { parent_id: parent, text } = sent;
        await c.query(POST, [sent.id, id, me, parent, text, ...judged(text)]);
        return { comment: await mine(c, sent.id, me) };
      }),
    );
    if (saved) reply(res, saved.comment);
  }

  @Get("me/comments")
  async onEpisode(@Query("episode") episode: string, @Res() res: Response): Promise<void> {
    const session = caller(res, episode);
    if (!session) return;
    const values = [session.accountId, episode];
    const body = await withActor(db(), session.ctx, async (c) => {
      const own = await c.query<Mine>(ON_EPISODE, values);
      const liked = await c.query<{ id: string }>(LIKED, values);
      const blocked = await c.query<{ id: string }>(BLOCKED, values);
      const ids = ({ rows }: { rows: { id: string }[] }) => rows.map((row) => row.id);
      return { items: own.rows, liked: ids(liked), blocked: ids(blocked) };
    });
    reply(res, body);
  }

  @Patch("me/comments/:id")
  async edit(@Param("id") id: string, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    const sent = session && sentBody(res, CommentEdit, body);
    if (!sent) return;
    const me = session.accountId;
    const saved = await written(res, () =>
      withActor(db(), session.ctx, async (c) => {
        await c.query(EDIT, [id, me, sent.text, ...judged(sent.text)]);
        return { comment: await mine(c, id, me) };
      }),
    );
    if (saved) reply(res, saved.comment);
  }

  @Delete("me/comments/:id")
  async wipe(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    if (!session) return;
    const was = await withActor(db(), session.ctx, async (c) => {
      await c.query(WIPE, [id, session.accountId]);
      return mine(c, id, session.accountId);
    });
    reply(res, was && { on: false });
  }
}
