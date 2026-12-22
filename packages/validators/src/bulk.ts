// VD-602, VD-603 (plan 08): what the Studio sends for a set of files, for a hundred episodes or for fifty dramas at once.
import { z } from "zod";
import { DramaEdit, EpisodeEdit } from "./drama";
import { RightsInput } from "./safety";

const BATCH = 100;
const { number, title, season, synopsis, language } = EpisodeEdit.shape;
const id = z.uuid().toLowerCase();
const apart = (rows: readonly { id: string }[]) =>
  new Set(rows.map((row) => row.id)).size === rows.length;
/** An edit names at least one member beside the id and the revision. */
const some = (row: object) => Object.keys(row).length > 2;

/** A film of a set. Its name says the number and the title; what stands beside it is the creator's own word. */
const film = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .regex(/^[^\p{Cc}\p{Cs}]*$/u),
  number,
  season,
  title,
  /** For a number that an episode holds already: the new film for it, a new number for the old draft, or neither. */
  answer: z.enum(["replace", "renumber", "skip"]).optional(),
});
export const EpisodeSetInput = z.strictObject({ files: z.array(film).min(1).max(BATCH) });
export type EpisodeSetInput = z.infer<typeof EpisodeSetInput>;

const saved = z
  .strictObject({ id, revision: z.int().min(1), title, season, synopsis, language })
  .refine(some);
export const EpisodesSave = z.strictObject({
  episodes: z.array(saved).min(1).max(BATCH).refine(apart),
});
export type EpisodesSave = z.infer<typeof EpisodesSave>;

const { shape } = DramaEdit;
const genres = shape.genres.unwrap().min(1);
const about = z.object({
  language: shape.language.unwrap(),
  rating: shape.rating.unwrap(),
  descriptors: shape.descriptors.unwrap(),
}).shape;
/** A rating above U names its reasons. */
const reasoned = ({
  rating = "U",
  descriptors = [],
}: {
  rating?: string | undefined;
  descriptors?: string[] | undefined;
}) => rating === "U" || descriptors.length > 0;
const reasons = { path: ["descriptors"] };
const differs = z
  .strictObject({ id, ...z.object(about).partial().shape })
  .refine(reasoned, reasons);
/** What is said once for a set of episodes, and apart for those that differ. Genre, AI and rights are the drama's. */
export const SetForm = z
  .strictObject({
    ...about,
    genres,
    ai_made: z.boolean(),
    rights: RightsInput,
    episodes: z.array(differs).min(1).max(BATCH).refine(apart),
  })
  .refine(reasoned, reasons);
export type SetForm = z.infer<typeof SetForm>;

const ids = z
  .array(id)
  .min(2)
  .max(50)
  .refine((some) => new Set(some).size === some.length);
/** One thing for every ticked drama. None of them can be the next of them all. */
export const DramasSave = z
  .discriminatedUnion("set", [
    z.strictObject({ ids, set: z.literal("genres"), to: genres }),
    z.strictObject({ ids, set: z.literal("comments"), to: z.enum(["open", "closed"]) }),
    z.strictObject({ ids, set: z.literal("next_drama_id"), to: id.nullable() }),
    z.strictObject({ ids, set: z.literal("state"), to: z.literal("hidden") }),
  ])
  .refine((save) => save.set !== "next_drama_id" || !save.ids.includes(save.to ?? ""), {
    path: ["to"],
  });
export type DramasSave = z.infer<typeof DramasSave>;
