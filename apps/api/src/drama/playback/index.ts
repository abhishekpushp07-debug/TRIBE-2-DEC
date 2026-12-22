// Free and locked play addresses (VD-301 to VD-312).
import type { Controllers, Operation } from "../shared";
import { NextController } from "./next";
import { PassController } from "./pass";

export const CONTROLLERS: Controllers = [PassController, NextController];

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
export const orNull = ({ type, ...more }: Schema): Schema => ({ ...more, type: [type, "null"] });
const PASS_LIST = list(
  object({ base: text, query: text, expires_at: time, access_until: orNull(time) }),
);
const PASSES = object({
  file: text,
  passes: PASS_LIST,
  episodes: list(object({ id: text, number: whole, pass: whole, path: text })),
  folder_key: {
    ...orNull(text),
    description:
      "base64url; only when the pass is for the whole drama. A card's sealed is one block of AES-128-CBC under it (no padding, the IV all zero): its 32 hex digits and a slash are the episode's path",
  },
  renew_after: orNull(time),
  next: orNull(whole),
  renew: orNull(text),
});
const PLAY = object({
  base: text,
  file: text,
  query: text,
  expires_at: time,
  spare: orNull(object({ base: text, query: text })),
});
const card = {
  id: text,
  number: whole,
  season: whole,
  title: text,
  duration_ms: orNull(whole),
  sizes: list(object({ w: whole, mb_minute: { type: "number" } })),
  sound: list(text),
  captions: list(text),
  free: flag,
  poster: orNull(text),
};
const CARD = {
  ...object({ ...card, play: orNull(PLAY), sealed: orNull(text) }),
  required: Object.keys(card),
  description:
    "Only a free episode has the member play; null means ask for a pass after the age step. Only a locked one has sealed: its folder, for the holder of a pass with a folder_key. sizes: each quality by its width, with the megabytes (millions of bytes) a minute of it takes, sound included. sound and captions: the languages that are there",
};
const RENEW = { type: "object", required: ["renew"], properties: { renew: text } };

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
      "410": problem("GONE: a drama that left, with the reason its public page gives"),
      "429": problem("RATE_LIMITED"),
      "503": problem("PLAYBACK_UNAVAILABLE"),
    },
  },
  {
    method: "post",
    path: "/api/v1/dramas/{id}/pass/renew",
    operationId: "renewPass",
    summary:
      "While the database is away: the same passes again, from the renew text of the last answer",
    security: [],
    parameters: [{ name: "id", in: "path", required: true, schema: text }],
    requestBody: { required: true, content: { "application/json": { schema: RENEW } } },
    responses: {
      "200": answer(
        "The passes, at most until 90 minutes after the last real check",
        object({ passes: PASS_LIST }),
      ),
      "401": problem("TICKET_INVALID"),
      "429": problem("RATE_LIMITED"),
      "503": problem("PLAYBACK_UNAVAILABLE"),
    },
  },
  {
    method: "get",
    path: "/api/v1/public/dramas/{id}/next",
    operationId: "listNextEpisodes",
    summary: "The next five released episodes after a number; none when the drama is at its end",
    security: [],
    parameters: [
      { name: "id", in: "path", required: true, schema: text },
      {
        name: "after",
        in: "query",
        required: false,
        schema: { type: "integer", minimum: 0, maximum: 9999 },
      },
    ],
    responses: {
      "200": answer(
        "The cards. age_step: nothing here plays, ask for a pass after the age step",
        object({ episodes: list(CARD), completed: flag, age_step: flag }),
      ),
      "400": problem("VALIDATION_FAILED"),
      "404": problem("NOT_FOUND"),
      "410": problem("GONE, with the reason it left"),
      "429": problem("RATE_LIMITED"),
      "503": problem("DB_UNAVAILABLE"),
    },
  },
];
