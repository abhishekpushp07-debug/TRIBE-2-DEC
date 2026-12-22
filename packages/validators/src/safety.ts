// Drama safety inputs (plan 07, phase 7). Strict: an unknown member, an attachment for one, is a validation failure.
import { z } from "zod";
import { DESCRIPTORS } from "./drama";

const id = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
// PostgreSQL text cannot contain NUL. Unicode mode treats a valid surrogate pair as a single scalar.
const words = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\0\p{Cs}]*$/u);
const line = words(200).min(3);
const second = z.int().min(0).max(36_000);
/** Where staff saw it: the creator's notice names the episode and the second. */
const place = z.strictObject({ episode: id, second: second.optional() }).optional();

/** The category is checked against the dated clocks table, so a new one needs no release. */
export const ReportInput = z
  .strictObject({
    kind: z.enum(["drama", "episode", "channel", "comment", "account", "service"]),
    id: id.optional(),
    category: z.string().regex(/^[a-z][a-z_]{2,29}$/),
    text: words(1000).default(""),
    part: z.enum(["video", "sound", "caption", "cover", "text"]).optional(),
    second: second.optional(),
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
const inPackage = z.string().regex(/^(captions|sound)\/[A-Za-z0-9_-][A-Za-z0-9_./-]{0,80}$/);
/** What a removal takes when not the thing itself: one picture, files of the episode's package, acts of its owner, or their whole channel. */
const only = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("channel") }),
  z.strictObject({ kind: z.literal("cover") }),
  z.strictObject({ kind: z.literal("trailer") }),
  z.strictObject({ kind: z.literal("files"), paths: z.array(inPackage).min(1).max(8) }),
  z.strictObject({
    kind: z.literal("acts"),
    acts: z
      .array(z.enum(["upload", "release", "comment", "change"]))
      .min(1)
      .max(4),
  }),
]);
export const CaseDecideInput = z
  .strictObject({
    version,
    decision: z.enum(["no_breach", "remove", "label_ai", "answered"]),
    strike: z.boolean().default(false),
    only: only.optional(),
    place,
  })
  .refine((d) => d.only === undefined || d.decision === "remove", { path: ["only"] });
export type CaseDecideInput = z.infer<typeof CaseDecideInput>;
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
  role: z.enum(["reviewer", "senior", "child_safety", "admin", "editor"]),
  days: z.int().min(1).max(90),
});

/** Without a line it is about everything in the notice that is still open to an appeal. */
export const AppealInput = z.strictObject({ text: words(1000).min(3), line: id.optional() });
const reasons = z.array(z.enum(DESCRIPTORS)).max(DESCRIPTORS.length);
/** rated: what was hidden comes back under a higher age rating, which names its reasons. */
export const AppealDecideInput = z.discriminatedUnion("outcome", [
  z.strictObject({ outcome: z.literal("upheld") }),
  z.strictObject({ outcome: z.literal("overturned") }),
  z.strictObject({
    outcome: z.literal("rated"),
    rating: z.enum(["UA7", "UA13", "UA16"]),
    descriptors: reasons.min(1),
  }),
]);
const dutyDay = z.strictObject({
  day: z.iso.date(),
  reviewers: z.array(id).max(2),
  night: id.nullable(),
});
/** Who may do it, and that no day is short, is checked against the roles, so the answer can name the day. */
export const DutyInput = z.strictObject({
  month: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/),
  days: z
    .array(dutyDay)
    .max(31)
    .refine((all) => new Set(all.map((d) => d.day)).size === all.length),
});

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
});
export type ClaimInput = z.infer<typeof ClaimInput>;
export const CounterInput = z.strictObject({
  text: words(2000).min(3),
  accurate: stated,
  contact: person,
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
  place,
});
export const RatingInput = z
  .strictObject({ rating: z.enum(["U", "UA7", "UA13", "UA16"]), descriptors: reasons, place })
  .refine((r) => r.rating === "U" || r.descriptors.length > 0, { path: ["descriptors"] });
export const OrderInput = z.strictObject({
  kind: z.enum(["drama", "episode", "channel", "account"]),
  id,
  receivedAt: z.iso.datetime({ offset: true }),
  number: line.optional(),
  officer: line.optional(),
  law: line.optional(),
  links: words(2000).min(3).optional(),
});
/** One paper of an order, before and after it was sent to the store. */
export const PaperInput = z.strictObject({
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z
    .int()
    .min(1)
    .max(20 * 1024 ** 2),
  type: z.enum(["application/pdf", "image/jpeg", "image/png"]),
});
export type PaperInput = z.infer<typeof PaperInput>;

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
