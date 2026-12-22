// VD-304: the worker with the supplier's own block list, wired as main.ts does it, against the double of either supplier.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { checkSite, type CheckSite, pack } from "./check-lab.ts";
import { admin, built, type Json, rowsOf, worker } from "./drama-lab.ts";
import { store, type Supplier } from "./edge-lab.ts";
import { edgeHandlers, engine, openPurge } from "./purge-lab.ts";

/** The worker's part for the list, once it is built. */
export async function listParts(): Promise<Json> {
  const path = "apps/worker/dist/src/edge";
  assert.ok(
    existsSync(join(import.meta.dirname, "../..", path, "list.js")),
    "the worker keeps the supplier's own list",
  );
  return { ...(await built(`${path}/list.js`)), ...(await built(`${path}/lines.js`)) };
}

export type Kind = "drama" | "package" | "pass" | "free";
/** A name of the kind that nothing has yet. */
export function nameOf(kind: Kind): string {
  if (kind === "drama") return randomUUID();
  return kind === "pass" ? randomBytes(8).toString("hex") : pack();
}
/** Lines as our triggers write them; the statement tells the worker. */
export const addLines = (
  kind: Kind,
  names: string[],
  until = new Date(Date.now() + 3_600_000),
): Promise<Json> =>
  admin.query("insert into app.edge_blocks select $1, n, $2 from unnest($3::text[]) n", [
    kind,
    until,
    names,
  ]);
export const dropLines = (kind: Kind, names: string[]): Promise<Json> =>
  admin.query("delete from app.edge_blocks where kind = $1 and name = any ($2)", [kind, names]);
/** Our own lines, and what the worker believes that the supplier holds. */
export async function told(): Promise<{ ours: string[]; held: string[] }> {
  const names = async (sql: string) => (await rowsOf(sql)).map((r: Json) => String(r.name));
  return {
    ours: await names(
      "select kind || ':' || name as name from app.edge_blocks where until > now() order by 1",
    ),
    held: await names("select name from app.edge_held order by 1"),
  };
}
export const forgetLines = (): Promise<Json> =>
  admin.query("truncate app.edge_blocks, app.edge_held");

export interface ListSite extends CheckSite {
  /** The supplier's own list as the worker opens it; null where the supplier has none. */
  list: Json;
  stop: () => Promise<void>;
}
/** An edge with a running worker behind it. */
export async function listSite(supplier: Supplier): Promise<ListSite> {
  const { openList } = await listParts();
  await forgetLines();
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  const s = await checkSite(supplier);
  const list = openList(s.env);
  const stop = engine(edgeHandlers({ purge: openPurge(s.env), list, store, pool: worker }));
  return { ...s, list, stop };
}
