// VD-515, VD-517: the creator's tools for one comment, and what must be true of a comment before a tool touches it.
import type { Response } from "express";
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import { sendProblem } from "../../problem";
import { caller, reply } from "./input";

// What someone the creator blocked writes is in no list and no tool, whatever else is wrong with it (VD-517.03). The creator
// may read their own blocks, so this is no secret; without the block the comment waits here like any other.
export const unblocked = (owner: string, writer: string): string =>
  `not exists (select from app.blocks b where b.owner_id = ${owner} and b.account_id = ${writer})`;

// The writer may have changed the text since the creator read it: only what is unchanged since "read_at", the time his list
// was read, may be let through. Without that time only a text that was never edited is.
export const unchanged = (time: string): string =>
  `(edited_at is null or edited_at <= coalesce(${time}::timestamptz, '-infinity'))`;
// What each tool changes, and what must be true of the comment. Letting a held comment through is the same act as showing a
// hidden one: DELETE hide.
const MOVES = {
  hide: { put: ["state = 'hidden'", "true"], remove: ["state = 'shown'", unchanged("$3")] },
  pin: {
    put: ["pinned = true", "state = 'shown' and parent_id is null"],
    remove: ["pinned = false", "true"],
  },
  heart: { put: ["hearted = true", "true"], remove: ["hearted = false", "true"] },
} as const;
type Tool = keyof typeof MOVES;
const isTool = (value: string): value is Tool => Object.hasOwn(MOVES, value);
/** The comment on a drama of $2, locked, and whether the tool may touch it. $3 is the time the creator read it. */
const FOUND = (rule: string) => `select ${rule} as may, $3::text as read_at from app.comments
  where id = $1 and owner_id = $2 and state <> 'deleted' and ${unblocked("$2", "comments.account_id")} for update`;
const UNPIN = `update app.comments set pinned = false where pinned and id <> $1 and owner_id = $2
  and episode_id = (select episode_id from app.comments where id = $1 and owner_id = $2)`;

interface Use {
  tool: Tool;
  way: "put" | "remove";
  values: [id: string, me: string];
  readAt: string | null;
}
/** Uses a tool on one comment. False when the comment is not as the tool needs it, null when there is none. */
async function move(c: PoolClient, { tool, way, values, readAt }: Use): Promise<boolean | null> {
  const [change, rule] = MOVES[tool][way];
  const { rows } = await c.query<{ may: boolean }>(FOUND(rule), [...values, readAt]);
  const [found] = rows;
  if (found === undefined) return null;
  if (!found.may) return false;
  if (tool === "pin" && way === "put") await c.query(UNPIN, values);
  await c.query(`update app.comments set ${change} where id = $1 and owner_id = $2`, values);
  return true;
}
export async function use(
  res: Response,
  path: { id: string; tool: string },
  sent: Pick<Use, "way" | "readAt">,
): Promise<void> {
  const session = caller(res, path.id);
  if (!session) return;
  const { id, tool } = path;
  if (!isTool(tool)) {
    reply(res, null);
    return;
  }
  const values: Use["values"] = [id, session.accountId];
  const moved = await withActor(db(), session.ctx, (c) => move(c, { tool, values, ...sent }));
  if (moved === false) sendProblem(res, "MOVE_REFUSED");
  else reply(res, moved && { on: sent.way === "put" });
}
