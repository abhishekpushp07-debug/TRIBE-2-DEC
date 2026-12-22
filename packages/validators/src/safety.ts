// Drama safety inputs (plan 07, phase 7). Strict: an unknown member, an attachment for one, is a validation failure.
import { z } from "zod";

const id = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
// PostgreSQL text cannot contain NUL. Unicode mode treats a valid surrogate pair as a single scalar.
const words = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\0\p{Cs}]*$/u);
const line = words(200).min(3);

/** The category is checked against the dated clocks table, so a new one needs no release. */
export const ReportInput = z
  .strictObject({
    kind: z.enum(["drama", "episode", "channel", "comment", "account", "service"]),
    id: id.optional(),
    category: z.string().regex(/^[a-z][a-z_]{2,29}$/),
    text: words(1000).default(""),
    contact: line.optional(),
  })
  .refine((r) => (r.kind === "service" ? r.text !== "" : r.id !== undefined), {
    path: ["id"],
  });
export type ReportInput = z.infer<typeof ReportInput>;

const version = z.int().min(1);
export const CaseClaimInput = z.strictObject({ version });
export const CaseDecideInput = z.strictObject({
  version,
  decision: z.enum(["no_breach", "remove", "label_ai", "answered"]),
  strike: z.boolean().default(false),
});
export const CaseOutsideInput = z.strictObject({
  version,
  state: z.enum(["to_file", "filed", "not_needed"]),
});
export const CaseOpenInput = z.strictObject({
  kind: z.enum(["drama", "episode", "channel", "comment", "account"]),
  id,
  category: z.string().regex(/^[a-z][a-z_]{2,29}$/),
});
export const LiftInput = z.strictObject({ why: z.string().regex(/^[A-Z][A-Z_]{1,40}$/) });
export const LegalHoldInput = z.strictObject({
  kind: z.enum(["drama", "episode", "channel", "account"]),
  id,
  reason: line,
  reviewOn: z.iso.date(),
});
