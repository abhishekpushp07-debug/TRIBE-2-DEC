// VD-602, VD-603 (plan 08): what the Studio sends for a set of files, for a hundred episodes or for fifty dramas at once.
import { z } from "zod";
import { DramaEdit, EpisodeEdit } from "./drama";

const BATCH = 100;
const { title, season, synopsis, language } = EpisodeEdit.shape;
const id = z.uuid().toLowerCase();
const apart = (rows: readonly { id: string }[]) =>
  new Set(rows.map((row) => row.id)).size === rows.length;
/** An edit names at least one member beside the id and the revision. */
const some = (row: object) => Object.keys(row).length > 2;

const saved = z
  .strictObject({ id, revision: z.int().min(1), title, season, synopsis, language })
  .refine(some);
export const EpisodesSave = z.strictObject({
  episodes: z.array(saved).min(1).max(BATCH).refine(apart),
});
export type EpisodesSave = z.infer<typeof EpisodesSave>;

const ids = z
  .array(id)
  .min(2)
  .max(50)
  .refine((some) => new Set(some).size === some.length);
/** One thing for every ticked drama. None of them can be the next of them all. */
export const DramasSave = z
  .discriminatedUnion("set", [
    z.strictObject({ ids, set: z.literal("genres"), to: DramaEdit.shape.genres.unwrap().min(1) }),
    z.strictObject({ ids, set: z.literal("comments"), to: z.enum(["open", "closed"]) }),
    z.strictObject({ ids, set: z.literal("next_drama_id"), to: id.nullable() }),
    z.strictObject({ ids, set: z.literal("state"), to: z.literal("hidden") }),
  ])
  .refine((save) => save.set !== "next_drama_id" || !save.ids.includes(save.to ?? ""), {
    path: ["to"],
  });
export type DramasSave = z.infer<typeof DramasSave>;
