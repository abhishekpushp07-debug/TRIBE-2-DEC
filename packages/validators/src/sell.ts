// What may be sent about selling a drama (VD-619, VD-620). Strict, like drama.ts; the limits repeat those of the database.
import { z } from "zod";

const terms = {
  /** The first locked episode: 1 to 5 are free for everybody, always. */
  from_episode: z.int().min(6).max(500),
  /** Episodes in one block; null: the drama as a whole. */
  block_size: z.int().min(1).max(500).nullable(),
  /** A wish, in whole rupees, for the drama or for each block. */
  price_rupees: z.int().min(1).max(2000),
  /** Null: for good. */
  access_days: z.int().min(1).max(365).nullable(),
};
export const PlanInput = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("planned"), ...terms }),
  z.strictObject({ state: z.literal("on") }),
  z.strictObject({ state: z.literal("off") }),
]);
export type PlanInput = z.infer<typeof PlanInput>;
/** The moment whose plan is asked for; without one, now. */
export const PlanAsk = z.strictObject({ at: z.iso.datetime({ offset: true }).optional() });
