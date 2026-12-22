// VD-513: the dramas inside my playlist.
import { Body, Controller, Delete, Get, Param, Put, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { ItemInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { caller, cursor, reply, sentBody, written } from "./input";
import { ITEMS, placeOn, shelfPage } from "./lists";

interface Path {
  id: string;
  drama: string;
}
const ADD = `insert into app.playlist_items (playlist_id, drama_id) values ($1, $2) on conflict do nothing`;
const REMOVE = `delete from app.playlist_items where playlist_id = $1 and drama_id = $2`;

@Controller("api/v1/me/playlists/:id/items")
export class PlaylistItemsController {
  @Get()
  async read(
    @Param("id") id: string,
    @Query("after") after: unknown,
    @Res() res: Response,
  ): Promise<void> {
    const session = caller(res, id);
    if (!session) return;
    const page = await withActor(db(), session.ctx, async (c) => {
      const values = [id, session.accountId];
      const mine = await c.query(
        "select from app.playlists where id = $1 and owner_id = $2",
        values,
      );
      if (mine.rowCount !== 1) return null;
      return shelfPage(c, ITEMS, { key: id, after: cursor(after, "place"), present: false });
    });
    reply(res, page);
  }

  @Put(":drama")
  async add(@Param() path: Path, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res, path.id, path.drama);
    const sent = session && sentBody(res, ItemInput, body);
    if (!sent) return;
    const { after } = sent;
    const added = await written(res, () =>
      withActor(db(), session.ctx, async (c) => {
        await c.query(ADD, [path.id, path.drama]);
        if (after === undefined) return true;
        return placeOn(c, ITEMS, { key: path.id, drama: path.drama, after });
      }),
    );
    if (added !== null) reply(res, added ? { on: true } : null);
  }

  @Delete(":drama")
  async remove(@Param() path: Path, @Res() res: Response): Promise<void> {
    const session = caller(res, path.id, path.drama);
    if (!session) return;
    await withActor(db(), session.ctx, (c) => c.query(REMOVE, [path.id, path.drama]));
    res.status(200).json({ on: false });
  }
}
