// Drama safety inputs (plan 07, phase 7). Strict: an unknown member, an attachment for one, is a validation failure.
import { z } from "zod";
import { NOTICE_LANGUAGES } from "./languages";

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
export const CaseDecideInput = z.strictObject({
  version,
  decision: z.enum(["no_breach", "remove", "label_ai", "answered"]),
  strike: z.boolean().default(false),
  place,
});
/** "filed" needs the authority and the number it gave; nothing else has one. */
export const CaseOutsideInput = z.discriminatedUnion("state", [
  z.strictObject({ version, state: z.literal("to_file") }),
  z.strictObject({ version, state: z.literal("not_needed") }),
  z.strictObject({
    version,
    state: z.literal("filed"),
    route: z.enum(["cybercrime", "ncmec"]),
    number: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9/-]{3,39}$/),
  }),
]);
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
export const RatingInput = z.strictObject({
  rating: z.enum(["U", "UA7", "UA13", "UA16"]),
  descriptors: z.array(z.enum(["violence", "language", "fear", "substance", "themes"])).max(5),
  place,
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
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const language = z.enum(Object.keys(NOTICE_LANGUAGES));
export const AcceptInput = z.strictObject({
  scope,
  edition,
  digest,
});
/** A text as it goes out: a blank that the owner has not filled, [[like this]], may not be in it. */
const published = words(100_000)
  .min(1)
  .refine((body) => !body.includes("[["));
export const PublishInput = z.strictObject({ scope, en: published, hi: published });
export const NoticeInput = z.strictObject({ edition, locale: language, body: published });
export const SignatureInput = z.strictObject({
  digest,
  role: z.enum(["lawyer", "reader"]),
  name: line,
  signedOn: z.iso.date(),
});
export const ConsentInput = z.strictObject({
  purpose: z.enum(["messages", "suggestions", "research", "offers"]),
  given: z.boolean(),
  edition,
  locale: language,
  at: z.iso.datetime({ offset: true }),
});

// Account
export const DeletionInput = z.strictObject({ confirm: stated });
