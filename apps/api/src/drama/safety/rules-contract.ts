// The contract of the rules, the terms and the privacy notice (VD-717, VD-718).
import { AcceptInput, NoticeInput, PublishInput, SignatureInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { listOf, obj, operation, text, whole, yes } from "./kit";

const maybe = { type: ["string", "null"] };
const TEXT = { locale: text, body: text, digest: text, publishedAt: text };
const list = (item: Record<string, unknown>) => ({ type: "array", items: obj(item) });
const SLOT = {
  locale: text,
  edition: { type: ["integer", "null"] },
  digest: maybe,
  lawyer: maybe,
  reader: maybe,
};

export const rulesOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/public/rules",
    id: "getRules",
    summary:
      "The current community rules and creator terms in both languages, every edition with its date, and the paragraph that explains each code",
    output: obj({
      items: list({ scope: text, edition: whole, ...TEXT }),
      editions: list({ scope: text, edition: whole, publishedAt: text }),
      codes: { type: "object", additionalProperties: text },
    }),
    refuses: ["DB_UNAVAILABLE"],
  }),
  operation({
    route: "get /api/v1/public/rules/{scope}/{edition}",
    id: "getRuleEdition",
    summary: "One edition as it was published; an older privacy notice in English",
    output: obj({ scope: text, edition: whole, items: list(TEXT) }),
    refuses: ["NOT_FOUND", "DB_UNAVAILABLE"],
  }),
  operation({
    route: "get /api/v1/public/privacy",
    id: "getNoticeLanguages",
    summary:
      "The privacy notice in English and 22 languages: which text is there, and when a lawyer and a native reader signed it",
    output: listOf(obj({ ...SLOT, name: text })),
    refuses: ["DB_UNAVAILABLE"],
  }),
  operation({
    route: "get /api/v1/public/privacy/{locale}",
    id: "getPrivacyNotice",
    summary:
      "The notice in one language; while that one is missing or not signed, in English with one line that says so",
    output: obj({ ...SLOT, body: text, publishedAt: text, line: maybe }),
    refuses: ["NOT_FOUND", "DB_UNAVAILABLE"],
  }),
  operation({
    route: "get /api/v1/me/rules",
    id: "getOpenRules",
    summary: "Which rules the caller has to accept before the next upload, release or comment",
    output: obj({ open: { type: "array", items: text } }),
    refuses: [],
  }),
  operation({
    route: "post /api/v1/me/rules",
    id: "acceptRules",
    summary:
      "Accept the current edition, named by its number and the digest of the text that was read",
    input: AcceptInput,
    output: obj({ accepted: yes }),
    refuses: ["VALIDATION_FAILED", "REVISION_CHANGED"],
  }),
  operation({
    route: "post /api/v1/staff/rules",
    id: "publishRules",
    summary: "Staff: publish the next edition of a text in both languages at once",
    input: PublishInput,
    status: 201,
    output: obj({ edition: whole }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN"],
  }),
  operation({
    route: "post /api/v1/staff/rules/languages",
    id: "addNoticeLanguage",
    summary: "Staff: the current privacy notice in one more language; it shows once it is signed",
    input: NoticeInput,
    status: 201,
    output: obj({ digest: text }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "REVISION_CHANGED", "MOVE_REFUSED"],
  }),
  operation({
    route: "post /api/v1/staff/rules/signatures",
    id: "signNotice",
    summary: "Staff: write down who signed a text on paper, and when",
    input: SignatureInput,
    status: 201,
    output: obj({ signed: yes }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED"],
  }),
];
