// What every page of numbers asks first: who calls, about which drama, and may they read its numbers? For everybody else the
// drama is not there.
import type { Response } from "express";
import type { PoolClient } from "pg";
import { validate } from "@tribe/validators";
import { db, withActor } from "../../db";
import { sendProblem } from "../../problem";
import { isId, signedIn } from "../shared";
import { mayStudio } from "./rights";

/** A page: `schema` for its query, `read` for its answer in one transaction of the caller. */
export interface Page<T> {
  readonly schema: Parameters<typeof validate<T>>[0];
  readonly read: (c: PoolClient, drama: string, query: T) => Promise<object>;
}
const DRAMA = "select channel_id from app.dramas where id = $1";
/** The time up to which everything is counted. */
const AS_OF = "select min(done_to) as as_of from app.walk_rolls";

interface Asked {
  readonly id: string;
  readonly query: unknown;
}
export async function numbers<T>(
  res: Response,
  { id, query }: Asked,
  { schema, read }: Page<T>,
): Promise<void> {
  const session = signedIn(res);
  if (!session) return;
  const answer = await withActor(db(), session.ctx, async (c) => {
    const { rows } = isId(id) ? await c.query<{ channel_id: string }>(DRAMA, [id]) : { rows: [] };
    if (!rows[0] || !(await mayStudio(c, rows[0].channel_id, "numbers"))) return null;
    const asked = validate(schema, query);
    if (!asked.ok) return asked;
    const counted = await c.query<{ as_of: Date }>(AS_OF);
    const page = { ...counted.rows[0], ...(await read(c, id, asked.value)) };
    return { ok: true as const, page };
  });
  if (!answer) sendProblem(res, "NOT_FOUND");
  else if (answer.ok) res.status(200).json(answer.page);
  else sendProblem(res, "VALIDATION_FAILED", { issues: answer.issues });
}
