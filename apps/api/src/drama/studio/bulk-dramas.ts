// VD-603.10 (plan 08): one save sets the genre, the comments or the next drama of 2 to 50 dramas, or hides them.
import type { PoolClient } from "pg";
import type { DramasSave } from "@tribe/validators";
import { DRAMA, type Drama } from "../catalogue/rows";
import { type Undo, openAll, put, refuse, remember, wayBack } from "./bulk-kit";

/** The right each needs in the channel. */
const RIGHTS = {
  genres: "edit",
  next_drama_id: "edit",
  comments: "comments",
  state: "release",
} as const;
const CLOSED = `select d.id, coalesce(r.closed, false) as closed
  from app.dramas d left join app.comment_rules r on r.drama_id = d.id where d.id = any($1::uuid[])`;

async function close(c: PoolClient, dramas: readonly Drama[], to: string) {
  const ids = dramas.map(({ id }) => id);
  const { rows } = await c.query<{ id: string; closed: boolean }>(CLOSED, [ids]);
  await put(
    c,
    "comments",
    ids.map((id) => ({ id, closed: to === "closed" })),
  );
  return dramas.map((drama) => ({ ...drama, ...rows.find(({ id }) => id === drama.id) }));
}

export async function saveDramas(
  c: PoolClient,
  { ids, set, to }: DramasSave,
): Promise<{ id: string }> {
  const dramas = await openAll(c, ids, RIGHTS[set]);
  const stuck = dramas.filter(
    ({ held, state }) => held || (set === "state" && state !== "published"),
  );
  refuse(
    "MOVE_REFUSED",
    stuck.map(({ id, title, state }) => ({ id, title, state })),
  );
  const keep = { wanted: RIGHTS[set], dramas: ids };
  if (set === "comments")
    return remember(c, "comments", { ...keep, rows: await close(c, dramas, to) });
  const wanted = dramas.map(({ id, revision }) => ({ id, revision, [set]: to }));
  await put(c, "dramas", wanted);
  const rows = dramas.map(({ id, title, revision, [set]: was }) => ({
    id,
    title,
    revision: revision + 1,
    [set]: was,
  }));
  return remember(c, "dramas", { ...keep, rows });
}

export async function savedDramas(
  c: PoolClient,
  ids: readonly string[],
  edit: string | undefined,
): Promise<{ dramas: Drama[]; undo: Undo | null }> {
  const found = await c.query<Drama>(`${DRAMA} and id = any($1::uuid[]) order by id desc`, [ids]);
  return { dramas: found.rows, undo: await wayBack(c, edit) };
}
