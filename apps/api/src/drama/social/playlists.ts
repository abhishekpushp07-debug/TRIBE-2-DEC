// VD-513: playlists by viewers, the owner's side. The phone makes the id, so a repeated save is one list. Closing a list
// ends its code.
import { Body, Controller, Delete, Get, Param, Put, Res } from "@nestjs/common";
import type { Response } from "express";
import { PlaylistInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { caller, reply, sentBody, written } from "./input";

const SAVE = `insert into app.playlists as p (id, owner_id, title, visibility) values ($1, $2, $3, $4)
  on conflict (id) do update set title = excluded.title, visibility = excluded.visibility, updated_at = now(),
    code = case when excluded.visibility = 'private' and p.visibility <> 'private' then replace(gen_random_uuid()::text, '-', '') else p.code end
  returning id, title, visibility, code`;
const MINE = `select p.id, p.title, p.visibility, p.code, (select count(*)::int from app.playlist_items i where i.playlist_id = p.id) as size
  from app.playlists p where p.owner_id = $1 order by p.created_at desc, p.id`;
interface Playlist {
  id: string;
  title: string;
  visibility: string;
  code: string;
}

@Controller("api/v1/me/playlists")
export class PlaylistsController {
  @Get()
  async mine(@Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const read = await withActor(db(), session.ctx, (c) => c.query(MINE, [session.accountId]));
    res.status(200).json({ items: read.rows });
  }

  @Put(":id")
  async save(@Param("id") id: string, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    const sent = session && sentBody(res, PlaylistInput, body);
    if (!sent) return;
    const values = [id, session.accountId, sent.title, sent.visibility];
    const saved = await written(res, () =>
      withActor(db(), session.ctx, (c) => c.query<Playlist>(SAVE, values)),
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
