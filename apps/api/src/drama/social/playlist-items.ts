// VD-513: what is in my playlist: whole dramas and single episodes, each named by its own id. Every change makes a new revision
// of the list, and a move says which one it was made on, so of two phones that reorder at once the slower one is told.
import { Controller, Delete, Get, Param, Put, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { PlaceInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { Refused, expected } from "../catalogue/reply";
import { caller, pageEnd, reply, sentBody, written } from "./input";
import { ITEMS, placeOn } from "./lists";
import { change, ownPage } from "./playlist-page";

interface Path {
  id: string;
  item: string;
}
const ADD = `insert into app.playlist_items (playlist_id, drama_id, episode_id)
  select $1, coalesce(e.drama_id, $2), e.id from (values (1)) one left join app.episodes e on e.id = $2 on conflict do nothing`;
const REMOVE = "delete from app.playlist_items where playlist_id = $1 and item_id = $2";

@Controller("api/v1/me/playlists/:id/items")
export class PlaylistItemsController {
  @Get()
  async read(
    @Param("id") id: string,
    @Query("after") sent: unknown,
    @Res() res: Response,
  ): Promise<void> {
    const session = caller(res, id);
    const after = session && pageEnd(res, sent, "place");
    if (!after) return;
    const list = { id, owner: session.accountId, after };
    reply(res, await withActor(db(), session.ctx, (c) => ownPage(c, list)));
  }

  /** At the end of the list; an item that is there already keeps its place. */
  @Put(":item")
  async add(@Param() { id, item }: Path, @Res() res: Response): Promise<void> {
    const session = caller(res, id, item);
    if (!session) return;
    const add = () => change(session, id, (c) => c.query(ADD, [id, item]));
    const revision = await written(res, add);
    if (revision !== null) reply(res, { on: true, revision });
  }

  @Put(":item/place")
  async place(
    @Param() { id, item }: Path,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const session = caller(res, id, item);
    const sent = session && sentBody(res, PlaceInput, req.body);
    if (!sent) return;
    const revision = await written(res, async () => {
      const read = expected(req);
      return change(session, id, async (c, made) => {
        if (made !== read + 1) throw new Refused("REVISION_CHANGED");
        const moved = await placeOn(c, ITEMS, { key: id, item, after: sent.after });
        if (!moved) throw new Refused("NOT_FOUND");
      });
    });
    if (revision !== null) reply(res, { on: true, revision });
  }

  @Delete(":item")
  async remove(@Param() { id, item }: Path, @Res() res: Response): Promise<void> {
    const session = caller(res, id, item);
    if (!session) return;
    const remove = () => change(session, id, (c) => c.query(REMOVE, [id, item]));
    const revision = await written(res, remove);
    if (revision !== null) reply(res, { on: false, revision });
  }
}
