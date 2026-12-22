// Inputs of the social lane (plan 07, phase 5). Strict: an unknown member is a validation failure.
import { z } from "zod";

/** The bell of a follow; leaving it out keeps the choice as it was. */
export const AlertChoice = z
  .object({ alerts: z.enum(["all", "some", "none"]).optional() })
  .strict();
