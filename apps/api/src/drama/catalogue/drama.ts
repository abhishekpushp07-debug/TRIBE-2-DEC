// VD-109, VD-110, VD-112 (plan 07): a creator's dramas: make, read, edit under If-Match, list and delete.
import { Controller, Delete, Get, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { DramaEdit, DramaInput } from "@tribe/validators";
import { enqueue } from "../../commands";
import { db, withActor } from "../../db";
import { Refused, expected, input, pageAfter, pathId, perform, signed } from "./reply";
import { DRAMA, type OwnDrama, add, change, current, ownDrama } from "./rows";

const PAGE = 30;

@Controller("api/v1")
export class DramaController {
  @Post("dramas")
  create(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const body = input(DramaInput, req);
      return perform(req, res, {
        me,
        operation: "drama.create",
        body,
        effect: async (c) => ({ status: 201, ref: { id: await add(c, me.accountId, body) } }),
        render: (c, { id = "" }) => ownDrama(c, id),
      });
    });
  }

  @Get("me/dramas")
  list(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const after = pageAfter(req);
      const page = `${DRAMA} and ($1::uuid is null or id < $1) order by id desc limit ${PAGE + 1}`;
      const found = await withActor(db(), me.ctx, (c) => c.query<OwnDrama>(page, [after]));
      const dramas = found.rows.slice(0, PAGE);
      const last = found.rows.length > PAGE ? dramas.at(-1) : undefined;
      res.json({ dramas, next: last?.id ?? null });
    });
  }

  @Get("dramas/:id")
  read(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const id = pathId(req);
      res.json(await withActor(db(), me.ctx, (c) => ownDrama(c, id)));
    });
  }

  @Patch("dramas/:id")
  edit(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const [id, body, revision] = [pathId(req), input(DramaEdit, req), expected(req)];
      const drama = await withActor(db(), me.ctx, async (c) => {
        await change(c, await current(c, id, revision), body);
        return ownDrama(c, id);
      });
      res.json(drama);
    });
  }

  @Delete("dramas/:id")
  remove(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const [id, revision] = [pathId(req), expected(req)];
      await withActor(db(), me.ctx, async (c) => {
        const drama = await current(c, id, revision);
        if (drama.published_at) throw new Refused("MOVE_REFUSED");
        const files = await c.query("select from app.media_assets where drama_id = $1 limit 1", [
          id,
        ]);
        const event = { topic: "drama.deleted", opKey: `drama.deleted:${id}`, subjectId: id };
        if (files.rowCount === 1) await enqueue(c, { ...event, actorId: me.accountId });
        await c.query("delete from app.dramas where id = $1", [id]);
      });
      res.json({ deleted: true });
    });
  }
}
