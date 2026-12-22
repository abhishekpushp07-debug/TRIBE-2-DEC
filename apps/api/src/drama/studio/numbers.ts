// The door of every page of a drama's numbers: a live session, a drama whose numbers the caller may read, the Studio's own
// connections. For everybody else the drama is not there.
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { validate } from "@tribe/validators";
import { studioDb, withActor } from "../../db";
import { Refused, signed } from "../catalogue/reply";
import { isId } from "../shared";
import { mayStudio } from "./rights";

/** A page: `query` checks what is asked, `read` answers it in one transaction of the caller. */
interface Page<T> {
  readonly query: Parameters<typeof validate<T>>[0];
  readonly read: (c: PoolClient, drama: string, asked: T) => Promise<object>;
}
const DRAMA = "select channel_id from app.dramas where id = $1";
/** The time up to which everything is counted. */
const AS_OF = "select min(done_to) as as_of from app.walk_rolls";

export function numbers<T>(req: Request, res: Response, { query, read }: Page<T>): Promise<void> {
  const { id } = req.params;
  return signed(res, async (me) => {
    const page = await withActor(studioDb(), me.ctx, async (c) => {
      const { rows } = isId(id) ? await c.query<{ channel_id: string }>(DRAMA, [id]) : { rows: [] };
      const may = rows[0] ? await mayStudio(c, rows[0].channel_id, "numbers") : false;
      if (!may || !isId(id)) throw new Refused("NOT_FOUND");
      const asked = validate(query, req.query);
      if (!asked.ok) throw new Refused("VALIDATION_FAILED", { issues: asked.issues });
      const counted = await c.query<{ as_of: Date }>(AS_OF);
      return { ...counted.rows[0], ...(await read(c, id, asked.value)) };
    });
    res.json(page);
  });
}
