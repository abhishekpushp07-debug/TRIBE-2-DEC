// What may be asked of the Studio (plan 07, phase 6). Strict: a member that is not known is refused, never passed over.
import { z } from "zod";
import { tidied } from "./search";

const channel = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  .optional();
/** One channel: the one that is named, or the caller's own. */
export const StudioQuery = z.strictObject({ channel });
export type StudioQuery = z.infer<typeof StudioQuery>;

/** The state of a drama or an episode as its creator reads it. */
export const STUDIO_STATES = ["live", "draft", "scheduled", "hidden", "held", "removed"] as const;
export const StudioFindQuery = z.strictObject({
  channel,
  q: z.string().default("").transform(tidied),
  state: z.enum(STUDIO_STATES).optional(),
  sort: z.enum(["newest", "views", "comments"]).default("newest"),
  /** How many rows the pages before held. */
  after: z
    .string()
    .regex(/^\d{1,6}$/)
    .default("0")
    .transform(Number),
});
export type StudioFindQuery = z.infer<typeof StudioFindQuery>;
