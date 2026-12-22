// VD-513: playlists by viewers, the owner's side. The phone makes the id, so a repeated save is one list. Closing a list ends
// its code. What others can read has clean words and its owner's public name on it.
import { Body, Controller, Delete, Get, Param, Put, Res } from "@nestjs/common";
import type { Response } from "express";
import { PlaylistInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { type Cover, THERE, covers, pictures } from "./cards";
import { caller, reply, sentBody, written } from "./input";
import { mayOpen } from "./names";

const WORDS = "p.id, p.title, p.description, p.visibility, p.code, p.revision";
const SAVE = `insert into app.playlists as p (id, owner_id, title, description, visibility) values ($1, $2, $3, $4, $5)
  on conflict (id) do update set title = excluded.title, description = excluded.description, visibility = excluded.visibility, updated_at = now(),
    code = case when excluded.visibility = 'private' and p.visibility <> 'private' then replace(gen_random_uuid()::text, '-', '') else p.code end
  returning ${WORDS}`;
const MINE = `select ${WORDS}, (select count(*)::int from app.playlist_items i where i.playlist_id = p.id) as size, ${covers(THERE)} as covers
  from app.playlists p where p.owner_id = $1 order by p.created_at desc, p.id`;

@Controller("api/v1/me/playlists")
export class PlaylistsController {
  @Get()
  async mine(@Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const { rows } = await withActor(db(), session.ctx, (c) =>
      c.query<{ covers: Cover[] }>(MINE, [session.accountId]),
    );
    res.json({ items: rows.map((list) => ({ ...list, covers: pictures(list.covers) })) });
  }

  @Put(":id")
  async save(@Param("id") id: string, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    const sent = session && sentBody(res, PlaylistInput, body);
    if (!sent) return;
    const { title, description, visibility } = sent;
    const saved = await written(res, () =>
      withActor(db(), session.ctx, async (c) => {
        if (visibility !== "private") await mayOpen(c, session.accountId, sent);
        return c.query<object>(SAVE, [id, session.accountId, title, description, visibility]);
      }),
    );
    if (saved) reply(res, saved.rows[0]);
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    if (!session) return;
    const gone = await withActor(db(), session.ctx, (c) =>
      c.query("delete from app.playlists where id = $1 and owner_id = $2", [id, session.accountId]),
    );
    reply(res, gone.rowCount === 1 ? { on: false } : null);
  }
}
