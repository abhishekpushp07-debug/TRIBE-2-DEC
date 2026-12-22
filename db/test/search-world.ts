// A catalogue for the search tests: dramas with real titles, released the way the platform sees it, so the triggers of 0043
// write the search rows.
import type { Row, Stage } from "./drama.ts";
import { type Plant, channels, force, plant } from "./feed-world.ts";

export interface Named extends Plant {
  title: string;
  synopsis?: string;
}
type Titled = Omit<Named, "channel"> & { channel?: string };

/** Released dramas with these titles, their ids in order. Without a channel each stands in one of ten. */
export async function release(s: Stage, dramas: readonly Titled[]): Promise<string[]> {
  const homes = await channels(s, 10);
  const whole = dramas.map((d, n) => ({ channel: homes[n % 10] ?? "", ...d }));
  const ids = await plant(s, whole);
  const texts = [ids, whole.map((d) => d.title), whole.map((d) => d.synopsis ?? "")];
  // A whole catalogue is written once by the worker's own job instead of once more by the triggers.
  if (ids.length < MANY) await s.seed(TEXTS, texts);
  else {
    await force(s, TEXTS, texts);
    for (let n = 0; n < ids.length; n += 500)
      await s.asWorker("select app.search_write($1)", [ids.slice(n, n + 500)]);
  }
  return ids;
}
const MANY = 5000;
const TEXTS = `update app.dramas d set title = x.title, synopsis = x.synopsis
  from unnest($1::uuid[], $2::text[], $3::text[]) as x (id, title, synopsis) where d.id = x.id`;

/** The dramas that have a search row, whatever their state. */
export const indexed = async (s: Stage, ids: readonly string[]): Promise<string[]> => {
  const found = await s.seed(
    "select drama_id as id from app.search_dramas where drama_id = any ($1)",
    [ids],
  );
  return found.map((row: Row) => row.id);
};
