// VD-603.05 (plan 08): for ten minutes the last bulk edit is taken back in one tap. A row that somebody changed since stays and is named.
import type { PoolClient } from "pg";
import { Refused } from "../catalogue/reply";
import { type Before, type Kind, openAll, put } from "./bulk-kit";

interface Stayed {
  id: string;
  number?: number | undefined;
  title: string;
}
interface Memory {
  kind: Kind;
  body: Before;
  stayed: Stayed[] | null;
}
/** An edit that was taken back in time answers the same for as long as it is remembered. */
async function memory(c: PoolClient, edit: string, lock = ""): Promise<Memory> {
  const found = await c.query<Memory>(
    `select kind, body, stayed from app.studio_memory
     where id = $1 and account_id = (select app.me()) and kind <> 'form'
       and (stayed is not null or at > now() - interval '10 minutes') ${lock}`,
    [edit],
  );
  const [row] = found.rows;
  if (!row) throw new Refused("UNDO_ENDED");
  return row;
}

/** Locks like the edit itself: first the dramas, then what is remembered. So it reads twice. */
export async function undo(c: PoolClient, edit: string): Promise<void> {
  const { body } = await memory(c, edit);
  await openAll(c, body.dramas, body.wanted);
  const { kind, stayed } = await memory(c, edit, "for update");
  if (stayed) return;
  const back = await put(c, kind, body.rows);
  const rest = body.rows.filter(({ id }) => !back.has(id));
  const names = rest.map(({ id, number, title }) => ({ id, number, title }));
  await c.query("update app.studio_memory set stayed = $2 where id = $1", [
    edit,
    JSON.stringify(names),
  ]);
}

export async function undone(
  c: PoolClient,
  edit: string,
): Promise<{ returned: number; changed: Stayed[] }> {
  const { body, stayed } = await memory(c, edit);
  const changed = stayed ?? [];
  return { returned: body.rows.length - changed.length, changed };
}
