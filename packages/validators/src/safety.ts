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
    part: z.enum(["video", "sound", "caption", "cover", "text"]).optional(),
    second: z.int().min(0).max(36_000).optional(),
    contact: line.optional(),
  })
  .refine((r) => (r.kind === "service" ? r.text !== "" : r.id !== undefined), {
    path: ["id"],
  });
export type ReportInput = z.infer<typeof ReportInput>;
export const TicketInput = z.strictObject({
  receipt: z.string().trim().toUpperCase().max(20),
  code: z.string().trim().toUpperCase().max(20),
});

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

// Staff
export const StaffLoginInput = z.strictObject({
  name: z.string().trim().toLowerCase().max(40),
  password: z.string().max(200),
  code: z.string().trim().max(10),
});
export const StaffEnrolInput = z.strictObject({
  invite: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  password: z.string().min(12).max(200),
});
export const StaffInviteInput = z.strictObject({
  accountId: id,
  name: z.string().regex(/^[a-z][a-z0-9.]{2,39}$/),
});
export const StaffRoleInput = z.strictObject({
  accountId: id,
  role: z.enum(["reviewer", "senior", "child_safety", "admin"]),
  days: z.int().min(1).max(90),
});

export const AppealInput = z.strictObject({ text: words(1000).min(3) });
export const AppealDecideInput = z.strictObject({ outcome: z.enum(["upheld", "overturned"]) });
