// What a creator may send (plan 07). Strict, like auth.ts. The lists and lengths repeat the database's own checks, so a
// form can name the wrong field before the row is refused.
import { z } from "zod";

// PostgreSQL text holds neither NUL nor half a surrogate pair; a one-line text holds no control character at all.
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}\p{Cs}]*$/u);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\0\p{Cs}]*$/u);
/** An edit names at least one member. */
const some = (value: object) => Object.keys(value).length > 0;

// Ticks and badges: a name cannot wear the mark that our staff give (0219).
const PLAIN =
  /^[^\u221a\u237b\u24cb\u24e5\u2611\u2705\u2713\u2714\u272a\u{1f396}\u{1f3c5}\u{1f4a0}\u{1f4db}\u{1f530}\u{1f535}-\u{1f539}\u{1f5f8}\u{1f5f9}\u{1f6e1}\u{1f947}-\u{1f949}]*$/u;
const channel = {
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_]{2,29}$/),
  name: line(60).regex(PLAIN),
  bio: text(1000),
};
export const ChannelInput = z.strictObject({ ...channel, bio: channel.bio.optional() });
export const ChannelEdit = z.strictObject(channel).partial().refine(some);

export const LANGUAGES = "hi en bn te mr ta ur gu kn or ml pa as bho".split(" ");
export const GENRES =
  "romance family revenge thriller crime mystery comedy horror fantasy action youth history devotional social".split(
    " ",
  );
export const DESCRIPTORS = "violence nudity sex language horror substance themes".split(" ");
export const RATINGS = ["U", "UA7", "UA13", "UA16"];

const distinct = (values: readonly string[]) => new Set(values).size === values.length;
const drama = {
  title: line(120),
  language: z.enum(LANGUAGES),
  synopsis: text(2000),
  genres: z.array(z.enum(GENRES)).max(3).refine(distinct),
  rating: z.enum(RATINGS),
  descriptors: z.array(z.enum(DESCRIPTORS)).refine(distinct),
  ai_made: z.boolean(),
  free_episodes: z.int().min(5).max(500),
};
const { title, language, ...details } = drama;
export const DramaInput = z.strictObject({
  title,
  language,
  ...z.object(details).partial().shape,
});
const count = z.int().min(1).max(500);
export const DramaEdit = z
  .strictObject({
    ...drama,
    completed: z.boolean(),
    planned_episodes: count.nullable(),
    listed: z.boolean(),
    next_drama_id: z.uuid().nullable(),
  })
  .partial()
  .refine(some);
export type DramaInput = z.infer<typeof DramaInput>;
export type DramaEdit = z.infer<typeof DramaEdit>;

const BATCH = 100;
const label = { title: text(120), season: z.int().min(1).max(50) };
const slot = z.strictObject({ ...label, number: count }).partial();
export const EpisodesInput = z.strictObject({ episodes: z.array(slot).min(1).max(BATCH) });
/** A rating of null is the drama's own. */
export const EpisodeEdit = z
  .strictObject({
    ...label,
    number: count,
    synopsis: text(1000),
    rating: drama.rating.nullable(),
    descriptors: drama.descriptors,
  })
  .partial()
  .refine(some);
const renamed = z.strictObject({ id: z.uuid(), ...z.object(label).partial().shape });
export const EpisodesRename = z.strictObject({ episodes: z.array(renamed).min(1).max(BATCH) });
/** Draft episodes in their new order; they share out the numbers they hold now. */
export const EpisodesOrder = z.strictObject({
  ids: z.array(z.uuid()).min(2).max(500).refine(distinct),
});
export type EpisodesInput = z.infer<typeof EpisodesInput>;
export type EpisodeEdit = z.infer<typeof EpisodeEdit>;
export type EpisodesRename = z.infer<typeof EpisodesRename>;

const ends = { from: count, to: count.optional() };
const forward = ({ from, to = from }: { from: number; to?: number | undefined }) => to >= from;
/** Null takes the plan back. */
const release_at = z.iso.datetime({ offset: true }).nullable();
export const EpisodeRange = z.strictObject(ends).refine(forward);
export const EpisodeSchedule = z.strictObject({ ...ends, release_at }).refine(forward);
export const DramaSchedule = z.strictObject({ release_at });
