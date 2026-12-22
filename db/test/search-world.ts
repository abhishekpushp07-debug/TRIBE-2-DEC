// A catalogue for the search tests: dramas with real titles, released the way the platform sees it, so the triggers of 0043
// write the search rows.
import type { Row, Stage } from "./drama.ts";
import { type Plant, channels, plant } from "./feed-world.ts";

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
  await s.seed(
    `update app.dramas d set title = x.title, synopsis = x.synopsis
     from unnest($1::uuid[], $2::text[], $3::text[]) as x (id, title, synopsis) where d.id = x.id`,
    [ids, whole.map((d) => d.title), whole.map((d) => d.synopsis ?? "")],
  );
  return ids;
}

/** The dramas that have a search row, whatever their state. */
export const indexed = async (s: Stage, ids: readonly string[]): Promise<string[]> => {
  const found = await s.seed(
    "select drama_id as id from app.search_dramas where drama_id = any ($1)",
    [ids],
  );
  return found.map((row: Row) => row.id);
};
