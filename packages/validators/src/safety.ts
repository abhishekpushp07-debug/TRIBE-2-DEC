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
    /** Whose face or name it is: the sender's own, or somebody's whom they help. */
    about: z.strictObject({ who: z.enum(["me", "other"]), name: words(200).min(1) }).optional(),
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
export const UndoHidesInput = z.strictObject({ caseIds: z.array(id).min(1).max(200) });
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

// Rights
const person = z.strictObject({ name: line, address: line, email: z.email().max(200) });
const stated = z.literal(true);
export const ClaimInput = z.strictObject({
  kind: z.enum(["drama", "episode"]),
  ids: z.array(id).min(1).max(100),
  work: words(1000).min(3),
  proof: words(2000).min(3),
  claimant: person,
  goodFaith: stated,
  accurate: stated,
  signature: line,
  /** A code that came back from this phone (auth/start with the purpose claim). */
  reach: z
    .strictObject({ challengeId: id, device: z.string().regex(/^[A-Za-z0-9_-]{43}$/) })
    .optional(),
});
export type ClaimInput = z.infer<typeof ClaimInput>;
export const CounterInput = z.strictObject({
  text: words(2000).min(3),
  proof: words(2000).min(3).optional(),
  accurate: stated,
  contact: person,
  signature: line,
});
export type CounterInput = z.infer<typeof CounterInput>;
export const RightsInput = z
  .strictObject({
    picture: z.enum(["own", "licensed", "unsure"]),
    story: z.enum(["own", "licensed", "unsure"]),
    music: z.enum(["own", "licensed", "library", "none", "unsure"]),
    proof: words(2000).min(3).optional(),
    realPerson: z.boolean().default(false),
    personConsent: z.boolean().default(false),
  })
  .refine((r) => r.proof !== undefined || ![r.picture, r.story, r.music].includes("licensed"), {
    path: ["proof"],
  });
export const LabelInput = z.strictObject({
  ai: z.boolean(),
  reason: z.enum(["file_mark", "viewer_report", "own_look", "wrong_label"]),
});
export const ProtectInput = z.strictObject({
  name: words(60).min(1),
  reason: z.enum(["well_known", "public_body", "reported"]),
});
export const NameDecideInput = z.strictObject({
  allow: z.boolean(),
  reason: z.enum(["honest_name", "fan_page", "copies_another"]),
});
export const MarkInput = z.strictObject({
  on: z.boolean(),
  reason: z.enum(["papers_seen", "known_brand", "wrong_mark"]),
});
export const RatingInput = z.strictObject({
  rating: z.enum(["U", "UA7", "UA13", "UA16"]),
  descriptors: z.array(z.enum(["violence", "language", "fear", "substance", "themes"])).max(5),
});
export const OrderInput = z.strictObject({
  kind: z.enum(["drama", "episode", "channel", "account"]),
  id,
  receivedAt: z.iso.datetime({ offset: true }),
  number: line.optional(),
  officer: line.optional(),
  law: line.optional(),
  links: words(2000).min(3).optional(),
});

// Rules and consents
const scope = z.enum(["community", "creator", "privacy"]);
const edition = z.int().min(1).max(100_000);
export const AcceptInput = z.strictObject({
  scope,
  edition,
  digest: z.string().regex(/^[0-9a-f]{64}$/),
});
export const PublishInput = z.strictObject({
  scope,
  en: words(100_000).min(1),
  hi: words(100_000).min(1),
});
export const ConsentInput = z.strictObject({
  purpose: z.enum(["messages", "suggestions", "research", "offers"]),
  given: z.boolean(),
  edition,
  locale: z.enum(["en", "hi"]),
  at: z.iso.datetime({ offset: true }),
});

// Account
export const DeletionInput = z.strictObject({ confirm: stated });
