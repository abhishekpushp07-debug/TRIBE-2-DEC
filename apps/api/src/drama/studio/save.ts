// VD-603.01 to .04 (plan 08): one save for up to a hundred episodes of a drama. The drama is locked, then its rows in the order of
// their numbers, so saves of one drama happen in turn.
import type { PoolClient } from "pg";
import type { EpisodesSave } from "@tribe/validators";
import { Refused } from "../catalogue/reply";
import { type Episode, ownEpisodes } from "../catalogue/rows";
import { type Undo, openFor, put, refuse, remember, wayBack } from "./bulk-kit";

type Edits = EpisodesSave["episodes"];
type Words = Pick<Episode, "title" | "season" | "synopsis" | "language">;
type Row = Words & Pick<Episode, "id" | "number" | "revision" | "state">;

export async function save(c: PoolClient, drama: string, edits: Edits): Promise<{ id: string }> {
  await openFor(c, drama, "edit");
  const found = await c.query<Row>(
    `select id, number, revision, state, title, season, synopsis, language from app.episodes
     where drama_id = $1 and id = any($2::uuid[]) order by number for no key update`,
    [drama, edits.map(({ id }) => id)],
  );
  if (found.rowCount !== edits.length) throw new Refused("NOT_FOUND");
  const rows = edits.flatMap(({ id, revision }, i) =>
    found.rows
      .filter((now) => now.id === id)
      .map((now) => ({ row: i + 1, ...now, late: now.revision !== revision })),
  );
  refuse(
    "REMOVED_BY_PLATFORM",
    rows.filter(({ state }) => state === "removed"),
  );
  refuse(
    "REVISION_CHANGED",
    rows.filter(({ late }) => late),
  );
  await put(c, "episodes", edits);
  const seasons = new Map(edits.map(({ id, season }) => [id, season]));
  const before = found.rows.map((row) => ({
    ...row,
    revision: row.revision + 1,
    gave: seasons.get(row.id),
  }));
  return remember(c, "episodes", { wanted: "edit", dramas: [drama], rows: before });
}

interface Saved {
  episodes: Episode[];
  undo: Undo | null;
}
export async function saved(
  c: PoolClient,
  [drama, edits]: readonly [string, Edits],
  edit: string | undefined,
): Promise<Saved> {
  const { episodes } = await ownEpisodes(c, drama);
  const ids = new Set(edits.map(({ id }) => id));
  return { episodes: episodes.filter(({ id }) => ids.has(id)), undo: await wayBack(c, edit) };
}
