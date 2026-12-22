// The contract of a creator's notices, appeals and record (VD-706 to VD-708).
import { AppealInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { listOf, obj, operation, text, whole, yes } from "./kit";

const maybe = { type: ["string", "null"] };
const maybeWhole = { type: ["integer", "null"] };
const appeal = {
  type: ["string", "null"],
  enum: ["possible", "open", "upheld", "overturned", "rated", null],
};
/** What was met, and where it was seen. */
const THING = {
  id: text,
  targetKind: text,
  targetId: text,
  drama: maybe,
  episode: maybeWhole,
  second: maybeWhole,
  appeal,
  canCounter: yes,
};
const SAID = obj({ title: text, body: text });
/** One act. count: how many things it met; the notice names the first of them. */
const NOTICE = {
  ...THING,
  kind: text,
  rule: text,
  until: maybe,
  detail: maybe,
  createdAt: text,
  appealUntil: maybe,
  left: maybe,
  level: maybe,
  link: maybe,
  count: whole,
  en: SAID,
  hi: SAID,
};
const STRIKE = obj({ level: text, rule: text, createdAt: text, endsAt: text, pausedUntil: maybe });
export const noticeOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/me/notices",
    id: "listMyNotices",
    summary: "What was hidden, removed, lifted or counted against the caller, in Hindi and English",
    output: listOf(obj(NOTICE)),
    refuses: [],
  }),
  operation({
    route: "get /api/v1/me/notices/{id}",
    id: "getMyNotice",
    summary:
      "One notice with everything it is about; an inbox entry of kind strike or decision has its id",
    output: obj({ ...NOTICE, lines: { type: "array", items: obj(THING) } }),
    refuses: ["NOT_FOUND"],
  }),
  operation({
    route: "post /api/v1/me/notices/{id}/appeal",
    id: "appealNotice",
    summary:
      "One appeal against a decision, for one line of the notice or for all; another person decides",
    input: AppealInput,
    status: 201,
    output: obj({ id: text, lines: whole }),
    refuses: ["VALIDATION_FAILED", "NOT_FOUND", "MOVE_REFUSED"],
  }),
  operation({
    route: "get /api/v1/me/standing",
    id: "getMyStanding",
    summary: "The caller's strikes that still count, a pause, and how many uploads a day are open",
    output: obj({
      uploadsPerDay: whole,
      pausedUntil: maybe,
      strikes: { type: "array", items: STRIKE },
    }),
    refuses: [],
  }),
];
