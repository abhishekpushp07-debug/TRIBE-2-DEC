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

/** Locks the drama in the revision the caller last read. A caller with an older one gets the drama as it stands now. */
async function lock(c: PoolClient, id: string, revision: number): Promise<void> {
  const { revision: now } = await openDrama(c, id);
  if (now !== revision) throw new Refused("REVISION_CHANGED", { current: await ownDrama(c, id) });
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

/** A member the caller left out stays as it is; null clears one that may be empty. */
async function change(c: PoolClient, id: string, body: DramaEdit): Promise<void> {
  // "Complete" said once more is said anew: an episode may have left since, and then the rule (0111) refuses it.
  if (body.completed === true)
    await c.query("update app.dramas set completed = false where id = $1 and completed", [id]);
  const members =
    "title, language, synopsis, genres, rating, descriptors, ai_made, free_episodes, completed, planned_episodes, listed, next_drama_id";
  await c.query(
    `update app.dramas d set (${members}) = (select ${members} from jsonb_populate_record(d, $2::jsonb)) where id = $1`,
    [id, JSON.stringify(body)],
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
        await lock(c, id, revision);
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
        await lock(c, id, revision);
        const event = { topic: "drama.deleted", opKey: `drama.deleted:${id}`, subjectId: id };
        await enqueue(c, { ...event, actorId: me.accountId }); // the worker clears the store
        const gone = await c.query("delete from app.dramas where id = $1", [id]);
        // Row security keeps what was public once and what is held.
        if (gone.rowCount === 0) throw new Refused("MOVE_REFUSED");
      });
      res.json({ deleted: true });
    });
  }
}
