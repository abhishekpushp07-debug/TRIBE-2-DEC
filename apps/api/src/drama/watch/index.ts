// Viewer tickets, beacons, resume and history (VD-311, VD-501 to VD-507).
import { answer, flag, object, problem, text, ticketHeader, time, whole } from "../playback";
import type { Controllers, Operation } from "../shared";
import { ViewerController } from "./viewer";

export const CONTROLLERS: Controllers = [ViewerController];

const TICKET = object({
  ticket: text,
  kind: { type: "string", enum: ["guest", "member"] },
  paused: flag,
  age_confirmed: flag,
  now: time,
  expires_at: time,
});
const AGE = { type: "object", additionalProperties: false, properties: { age_confirmed: flag } };

export const OPERATIONS: readonly Operation[] = [
  {
    method: "post",
    path: "/api/v1/viewer/ticket",
    operationId: "createViewerTicket",
    summary:
      "A ticket for whoever watches: the account, the guest of the old ticket, or a new guest",
    security: [{ session: [] }, {}],
    parameters: [ticketHeader],
    requestBody: { required: false, content: { "application/json": { schema: AGE } } },
    responses: {
      "200": answer("The ticket, for 24 hours", TICKET),
      "400": problem("VALIDATION_FAILED"),
      "401": problem("SESSION_EXPIRED"),
      "429": problem("RATE_LIMITED"),
      "503": problem("PLAYBACK_UNAVAILABLE"),
    },
  },
  {
    method: "post",
    path: "/api/v1/viewer/merge",
    operationId: "mergeGuestHistory",
    summary:
      "Move the history of this phone's guest ticket to the signed-in account; may be repeated",
    security: [{ session: [] }],
    parameters: [{ ...ticketHeader, required: true }],
    responses: {
      "200": answer("How many episodes moved", object({ moved: whole })),
      "401": problem("NOT_AUTHENTICATED, SESSION_EXPIRED or TICKET_INVALID"),
      "429": problem("RATE_LIMITED"),
    },
  },
];
