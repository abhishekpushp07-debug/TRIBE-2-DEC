// Free and locked play addresses (VD-301 to VD-312).
import type { Controllers, Operation } from "../shared";
import { PassController } from "./pass";

export const CONTROLLERS: Controllers = [PassController];

type Schema = Record<string, unknown>;
export const problem = (description: string): Schema => ({
  description,
  content: { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } },
});
export const text = { type: "string" };
export const time = { type: "string", format: "date-time" };
export const whole = { type: "integer" };
export const object = (properties: Schema): Schema => ({
  type: "object",
  required: Object.keys(properties),
  additionalProperties: false,
  properties,
});
export const list = (items: unknown): Schema => ({ type: "array", items });
export const flag = { type: "boolean" };
export const answer = (description: string, schema: unknown): Schema => ({
  description,
  content: { "application/json": { schema } },
});
export const ticketHeader = {
  name: "X-Viewer-Ticket",
  in: "header",
  required: false,
  schema: text,
};
const PASSES = object({
  file: text,
  passes: list(object({ base: text, query: text, expires_at: time })),
  episodes: list(object({ id: text, number: whole, pass: whole, path: text })),
  renew_after: time,
  next: { type: ["integer", "null"] },
});

export const OPERATIONS: readonly Operation[] = [
  {
    method: "post",
    path: "/api/v1/dramas/{id}/pass",
    operationId: "createPass",
    summary: "Signed addresses for the episodes the caller may play; ask again after renew_after",
    security: [{ session: [] }, {}],
    parameters: [
      ticketHeader,
      { name: "id", in: "path", required: true, schema: text },
      { name: "download", in: "query", required: false, schema: { type: "string", enum: ["1"] } },
      { name: "from", in: "query", required: false, schema: whole },
    ],
    responses: {
      "200": answer("The passes", PASSES),
      "401": problem("NOT_AUTHENTICATED, SESSION_EXPIRED or TICKET_INVALID"),
      "403": problem(
        "EPISODE_LOCKED, AGE_CHECK_REQUIRED, or FORBIDDEN for a viewer who was cut off",
      ),
      "404": problem("NOT_FOUND"),
      "409": problem("MOVE_REFUSED: the grant ends before a download would"),
      "429": problem("RATE_LIMITED"),
      "503": problem("PLAYBACK_UNAVAILABLE"),
    },
  },
];
