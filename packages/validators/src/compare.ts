// VD-617: what is put side by side, and over which time. Strict: one kind of thing, two to five of it, one way to say when.
import { z } from "zod";

const DAY = 86_400_000;
const INDIA = 330 * 60_000;
/** The last day in India that is over. */
const lastDay = () => new Date(Date.now() + INDIA - DAY).toISOString().slice(0, 10);
const daysOf = (from = "", to = "") => (Date.parse(to) - Date.parse(from)) / DAY + 1;

const few = z
  .string()
  .transform((ids) => ids.split(","))
  .pipe(
    z
      .array(z.uuid().toLowerCase())
      .min(2)
      .max(5)
      .refine((ids) => new Set(ids).size === ids.length),
  );
const STEPS = {
  "24h": { unit: "hour", units: 24 },
  "7d": { unit: "day", units: 7 },
  "28d": { unit: "day", units: 28 },
} as const;

export const CompareQuery = z
  .strictObject({
    dramas: few.optional(),
    episodes: few.optional(),
    first: z.enum(["24h", "7d", "28d"]).optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .refine((q) => q.dramas ?? q.episodes, { path: ["dramas"] })
  .refine((q) => q.dramas === undefined || q.episodes === undefined, { path: ["episodes"] })
  .refine((q) => (q.first === undefined) !== (q.from === undefined), { path: ["first"] })
  .refine((q) => (q.to ?? "") <= lastDay(), { path: ["to"] })
  .refine((q) => (q.to ?? "") >= (q.from ?? ""), { path: ["to"] })
  .refine((q) => q.to === undefined || daysOf(q.from, q.to) <= 366, { path: ["from"] })
  .transform(({ dramas, episodes = [], first, from = null, to }) => ({
    ids: dramas ?? episodes,
    kind: dramas ? ("dramas" as const) : ("episodes" as const),
    /** The first of the same days for all, or null: each from its own release. */
    from,
    ...(first ? STEPS[first] : { unit: "day" as const, units: daysOf(from ?? "", to) }),
  }));
export type Compared = z.infer<typeof CompareQuery>;
