// The contract of the tickets (VD-624.06 and .08): what a creator sends and sees, and what our staff do.
import {
  TicketAnswerInput,
  TicketClaimInput,
  TicketLineInput,
  TicketOpenInput,
} from "@tribe/validators";
import { listOf, obj, operation, text, whole, yes } from "../safety/kit";
import type { Operation } from "../shared";
import { SEEN } from "../uploads/ticket-files-contract";

const one = (...values: string[]) => ({ type: "string", enum: values });
const maybe = (type: string) => ({ type: [type, "null"] });
const language = one("en", "hi");
const many = (items: object) => ({ type: "array", items });
const LINE = obj({ from: one("creator", "staff"), language, text, at: text });
const about = {
  dramaId: maybe("string"),
  drama: maybe("string"),
  episodeId: maybe("string"),
  episode: maybe("integer"),
};
const head = { id: text, number: whole, reason: text, language };
const times = { openedAt: text, dueAt: text };
const card = { ...head, state: one("open", "answered"), ...times, ...about };
const kind = one("picture", "clip");
const state = one("sending", "checking", "ready", "refused");
const FILE = obj({ id: text, kind, state, reason: maybe("string") });
const TICKET = obj({ ...card, lines: many(LINE), files: many(FILE) });
const hands = { version: whole, taken: yes, mine: yes };
const VERSION = obj({ version: whole });
const ROW = obj({
  language: one("all", "en", "hi"),
  asked: whole,
  answered: whole,
  inDay: whole,
  late: whole,
  waiting: whole,
  medianMinutes: maybe("integer"),
  slowestMinutes: maybe("integer"),
});

const mine: readonly Operation[] = [
  {
    ...operation({
      route: "get /api/v1/me/studio/tickets",
      id: "listMyTickets",
      summary: "The questions of one channel to our staff: what waits first, by its due time",
      output: listOf(obj(card)),
      refuses: ["VALIDATION_FAILED", "NOT_FOUND"],
    }),
    parameters: [{ name: "channel", in: "query", required: true, schema: text }],
  },
  operation({
    route: "get /api/v1/me/studio/tickets/{id}",
    id: "getMyTicket",
    summary: "One question with its lines, its files, its state and its due time",
    output: TICKET,
    refuses: ["NOT_FOUND"],
  }),
  operation({
    route: "post /api/v1/me/studio/tickets",
    id: "openTicket",
    summary:
      "Ask our staff about an episode, a drama or the channel. Due in 24 hours, or before a planned release that is nearer; ten may be open",
    input: TicketOpenInput,
    keyed: true,
    status: 201,
    output: TICKET,
    refuses: [
      "VALIDATION_FAILED",
      "IDEMPOTENCY_KEY_REQUIRED",
      "NOT_FOUND",
      "LIST_LIMIT",
      "IDEMPOTENCY_CONFLICT",
    ],
  }),
  operation({
    route: "post /api/v1/me/studio/tickets/{id}/lines",
    id: "addToTicket",
    summary: "One more line; after an answer it opens the question again",
    input: TicketLineInput,
    keyed: true,
    status: 201,
    output: TICKET,
    refuses: [
      "VALIDATION_FAILED",
      "IDEMPOTENCY_KEY_REQUIRED",
      "NOT_FOUND",
      "LIST_LIMIT",
      "IDEMPOTENCY_CONFLICT",
    ],
  }),
];

const desk: readonly Operation[] = [
  operation({
    route: "get /api/v1/staff/tickets",
    id: "listTickets",
    summary: "Staff: open questions of creators, what is due first on top, without their words",
    output: listOf(obj({ ...head, ...times, ...hands })),
    refuses: ["FORBIDDEN"],
  }),
  operation({
    route: "get /api/v1/staff/tickets/times",
    id: "getTicketTimes",
    summary: "Staff: how long the first answer took over the last 30 days, in each language",
    output: obj({ from: text, to: text, lines: many(ROW) }),
    refuses: ["FORBIDDEN"],
  }),
  operation({
    route: "get /api/v1/staff/tickets/{id}",
    id: "readTicket",
    summary: "Staff: one question with its lines and files; every reading is written down",
    output: obj({
      ...card,
      ...hands,
      lines: many(LINE),
      files: many(obj({ id: text, kind })),
    }),
    refuses: ["FORBIDDEN", "NOT_FOUND"],
  }),
  operation({
    route: "post /api/v1/staff/tickets/{id}/claim",
    id: "claimTicket",
    summary: "Staff: take a question; the version stops a second one on the same page",
    input: TicketClaimInput,
    output: VERSION,
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND", "REVISION_CHANGED"],
  }),
  operation({
    route: "post /api/v1/staff/tickets/{id}/answer",
    id: "answerTicket",
    summary: "Staff: the answer to the creator, by whoever took the question",
    input: TicketAnswerInput,
    output: VERSION,
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED", "REVISION_CHANGED"],
  }),
  operation({
    route: "get /api/v1/staff/tickets/{id}/files/{file}",
    id: "seeTicketFile",
    summary:
      "Staff: the same address for whoever has taken the question; each look is written down",
    output: SEEN,
    refuses: ["FORBIDDEN", "NOT_FOUND", "STORE_UNAVAILABLE"],
  }),
];
export const ticketOperations: readonly Operation[] = [...mine, ...desk];
