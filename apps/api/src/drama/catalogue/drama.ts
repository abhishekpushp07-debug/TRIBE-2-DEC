// VD-109, VD-110, VD-112 (plan 07): a creator's dramas: make, read, edit under If-Match, list and delete.
import { Controller, Delete, Get, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { DramaEdit, DramaInput } from "@tribe/validators";
import { enqueue } from "../../commands";
import { db, withActor } from "../../db";
import { Refused, expected, input, pageAfter, pathId, perform, signed } from "./reply";
import { DRAMA, type Drama, openDrama, ownDrama } from "./rows";

const PAGE = 30;

/** The drama, locked, in the revision the caller last read. */
async function current(c: PoolClient, id: string, revision: number): Promise<Drama> {
  const drama = await openDrama(c, id);
  if (drama.revision !== revision) throw new Refused("REVISION_CHANGED");
  return drama;
}

async function add(c: PoolClient, owner: string, body: DramaInput): Promise<string> {
  const made = await c.query<{ id: string }>(
    `insert into app.dramas (channel_id, owner_id, title, language, synopsis, genres, rating, descriptors, ai_made, free_episodes)
     select id, owner_id, $2, $3, $4, $5, $6, $7, $8, $9 from app.channels where owner_id = $1 returning id`,
    [
      owner,
      body.title,
      body.language,
      body.synopsis ?? "",
      body.genres ?? [],
      body.rating,
      body.descriptors ?? [],
      body.ai_made,
      body.free_episodes ?? 5,
    ],
  );
  const [row] = made.rows;
  if (!row) throw new Refused("CHANNEL_REQUIRED");
  return row.id;
}

/** A member the caller left out stays as it is. */
async function change(c: PoolClient, id: string, body: DramaEdit): Promise<void> {
  await c.query(
    `update app.dramas set title = coalesce($2, title), language = coalesce($3, language), synopsis = coalesce($4, synopsis),
       genres = coalesce($5, genres), rating = coalesce($6, rating), descriptors = coalesce($7, descriptors),
       ai_made = coalesce($8, ai_made), free_episodes = coalesce($9, free_episodes), completed = coalesce($10, completed)
     where id = $1`,
    [
      id,
      body.title,
      body.language,
      body.synopsis,
      body.genres,
      body.rating,
      body.descriptors,
      body.ai_made,
      body.free_episodes,
      body.completed,
    ],
  );
}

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
      const found = await withActor(db(), me.ctx, (c) => c.query<Drama>(page, [after]));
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
        await current(c, id, revision);
        await change(c, id, body);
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
