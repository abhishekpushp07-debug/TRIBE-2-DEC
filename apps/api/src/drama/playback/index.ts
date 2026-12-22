// Free and locked play addresses (VD-301 to VD-312).
import type { Controllers, Operation } from "../shared";
import { PassController } from "./pass";

export const CONTROLLERS: Controllers = [PassController];

const problem = (description: string) => ({
  description,
  content: { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } },
});
const text = { type: "string" };
const time = { type: "string", format: "date-time" };
const whole = { type: "integer" };
const object = (properties: Record<string, unknown>) => ({
  type: "object",
  required: Object.keys(properties),
  additionalProperties: false,
  properties,
});
const list = (items: unknown) => ({ type: "array", items });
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
    security: [{ session: [] }],
    parameters: [
      { name: "id", in: "path", required: true, schema: text },
      { name: "download", in: "query", required: false, schema: { type: "string", enum: ["1"] } },
      { name: "from", in: "query", required: false, schema: whole },
    ],
    responses: {
      "200": { description: "The passes", content: { "application/json": { schema: PASSES } } },
      "401": problem("NOT_AUTHENTICATED or SESSION_EXPIRED"),
      "403": problem("EPISODE_LOCKED, or FORBIDDEN for a viewer who was cut off"),
      "404": problem("NOT_FOUND"),
      "409": problem("MOVE_REFUSED: the grant ends before a download would"),
      "429": problem("RATE_LIMITED"),
      "503": problem("PLAYBACK_UNAVAILABLE"),
    },
  },
];
