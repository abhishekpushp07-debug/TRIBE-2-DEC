// VD-517: a creator's tools for the comments on their own dramas: hide, pin, heart, close, and a word list of their own.
import { Body, Controller, Delete, Get, Param, Put, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { normal } from "@tribe/policy";
import { CommentsInput, CommentsOpen, WordsInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { isId } from "../shared";
import { caller, cursor, paged, reply, sentBody, written } from "./input";

// Letting a held comment through is the same act as showing a hidden one: DELETE hide.
const MOVES = {
  hide: { put: "state = 'hidden'", remove: "state = 'shown'" },
  pin: { put: "pinned = true", remove: "pinned = false" },
  heart: { put: "hearted = true", remove: "hearted = false" },
} as const;
type Tool = keyof typeof MOVES;
const isTool = (value: string): value is Tool => Object.hasOwn(MOVES, value);
const UNPIN = `update app.comments set pinned = false where pinned and id <> $1 and owner_id = $2
  and episode_id = (select episode_id from app.comments where id = $1 and owner_id = $2)`;

// What someone the creator blocked writes is in no list and no tool, whatever else is wrong with it (VD-517.03). The creator
// may read their own blocks, so this is no secret; without the block the comment waits here like any other.
const unblocked = (owner: string, writer: string) =>
  `not exists (select from app.blocks b where b.owner_id = ${owner} and b.account_id = ${writer})`;

const PAGE = 30;
const LIST = `select c.id, c.drama_id, c.episode_id, c.parent_id, c.body as text, c.reason, ch.name as by, c.created_at,
    extract(epoch from c.created_at)::text as place
  from app.comments c left join app.channels ch on ch.owner_id = c.account_id and ch.state = 'active'
  where c.owner_id = $1 and c.state = $4 and ${unblocked("$1", "c.account_id")}
    and ($5::uuid is null or c.drama_id = $5) and ($6::text is null or position($6 in c.plain) > 0)
    and (not $7 or (c.parent_id is null and c.account_id <> $1
      and not exists (select from app.comments a where a.parent_id = c.id and a.account_id = $1 and a.state = 'shown')))
    and ($2::numeric is null or (c.created_at, c.id) < (to_timestamp($2::float8), $3::uuid))
  order by c.created_at desc, c.id desc limit ${String(PAGE)}`;
const SETTLE = `update app.comments set state = $3 where id = any ($1::uuid[]) and owner_id = $2 and state <> 'deleted' and state <> $3
  and ${unblocked("$2", "comments.account_id")}`;
interface Filter {
  state?: string;
  drama?: string;
  word?: string;
  after?: string;
}
/** The state to read, and the drama, the word in normal form and "not answered yet" that narrow it. */
function narrowed({ state, drama, word }: Filter) {
  const read = state === "hidden" || state === "shown" ? state : "held";
  const open = state === "unanswered";
  return [
    open ? "shown" : read,
    isId(drama) ? drama : null,
    word === undefined ? null : ` ${normal(word)}`,
    open,
  ];
}
const CLOSE = `insert into app.comment_rules (drama_id, closed) select id, $3 from app.dramas where id = $1 and owner_id = $2
  on conflict (drama_id) do update set closed = excluded.closed`;
const ADD_WORDS = `insert into app.words (owner_id, category, word, typed)
  select $1, 'own', w, t from unnest($2::text[], $3::text[]) x(w, t) where w <> '' on conflict do nothing`;

async function use(res: Response, path: { id: string; tool: string }, way: "put" | "remove") {
  const session = caller(res, path.id);
  if (!session) return;
  const { id, tool } = path;
  if (!isTool(tool)) {
    reply(res, null);
    return;
  }
  const values = [id, session.accountId];
  const moved = await written(res, () =>
    withActor(db(), session.ctx, async (c) => {
      if (tool === "pin" && way === "put") await c.query(UNPIN, values);
      return c.query(
        `update app.comments set ${MOVES[tool][way]} where id = $1 and owner_id = $2 and state <> 'deleted' and ${unblocked("$2", "comments.account_id")}`,
        values,
      );
    }),
  );
  if (moved) reply(res, moved.rowCount === 1 ? { on: way === "put" } : null);
}

@Controller("api/v1/creator")
export class CreatorCommentsController {
  @Get("comments")
  async waiting(@Query() query: Filter, @Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const values = [session.accountId, ...cursor(query.after), ...narrowed(query)];
    const { rows } = await withActor(db(), session.ctx, (c) =>
      c.query<{ id: string; place: string }>(LIST, values),
    );
    reply(
      res,
      paged(rows, PAGE, (comment) => comment.id),
    );
  }

  /** Up to 50 at once: let them through, or hide them. */
  @Put("comments")
  async settle(@Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    const sent = session && sentBody(res, CommentsInput, body);
    if (!sent) return;
    const values = [sent.ids, session.accountId, sent.show ? "shown" : "hidden"];
    const done = await withActor(db(), session.ctx, (c) => c.query(SETTLE, values));
    reply(res, { changed: done.rowCount ?? 0 });
  }

  @Put("comments/:id/:tool")
  put(@Param() path: { id: string; tool: string }, @Res() res: Response): Promise<void> {
    return use(res, path, "put");
  }
  @Delete("comments/:id/:tool")
  remove(@Param() path: { id: string; tool: string }, @Res() res: Response): Promise<void> {
    return use(res, path, "remove");
  }

  @Put("dramas/:id/comments")
  async open(@Param("id") id: string, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    const sent = session && sentBody(res, CommentsOpen, body);
    if (!sent) return;
    const values = [id, session.accountId, !sent.open];
    const done = await withActor(db(), session.ctx, (c) => c.query(CLOSE, values));
    reply(res, done.rowCount === 1 ? { open: sent.open } : null);
  }

  @Get("words")
  async words(@Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const { rows } = await withActor(db(), session.ctx, (c) =>
      c.query<{ typed: string }>(
        `select typed from app.words where owner_id = $1 order by typed collate "C"`,
        [session.accountId],
      ),
    );
    reply(res, { words: rows.map((row) => row.typed) });
  }

  /** The whole list at once: what is sent replaces what was there. */
  @Put("words")
  async replaceWords(@Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    const sent = session && sentBody(res, WordsInput, body);
    if (!sent) return;
    const { words } = sent;
    await withActor(db(), session.ctx, async (c) => {
      await c.query("delete from app.words where owner_id = $1", [session.accountId]);
      await c.query(ADD_WORDS, [session.accountId, words.map(normal), words]);
    });
    reply(res, { words });
  }
}
