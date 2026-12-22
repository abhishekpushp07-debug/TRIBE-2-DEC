// Free and locked play addresses (VD-301 to VD-312).
import type { Controllers, Operation } from "../shared";
import { findPlay, MarkController } from "./mark";
import { NextController } from "./next";
import { PassController } from "./pass";

export const CONTROLLERS: Controllers = [PassController, NextController, MarkController];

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
  object({
    base: text,
    query: text,
    expires_at: time,
    access_until: orNull(time),
    licence: {
      ...orNull(text),
      description:
        "What to show the licence server of a package whose manifest has the member seal; it ends with the pass",
    },
  }),
);
const PASSES = object({
  file: text,
  passes: PASS_LIST,
  episodes: list(object({ id: text, number: whole, pass: whole, path: text })),
  renew_after: orNull(time),
  next: orNull(whole),
  renew: orNull(text),
  mark: {
    ...orNull(text),
    description: "The small code to show over a locked episode; null when none is open",
  },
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
  free: flag,
  poster: orNull(text),
};
const CARD = {
  ...object({ ...card, play: orNull(PLAY) }),
  required: Object.keys(card),
  description:
    "Only a free episode has the member play; null means ask for a pass after the age step",
};
const RENEW = { type: "object", required: ["renew"], properties: { renew: text } };

export const OPERATIONS: readonly Operation[] = [
  findPlay,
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
      {
        name: "instead",
        in: "query",
        required: false,
        schema: text,
        description: "With download: the id of a phone that gives up its downloads for this one",
      },
      { name: "from", in: "query", required: false, schema: whole },
    ],
    responses: {
      "200": answer("The passes", PASSES),
      "400": problem("VALIDATION_FAILED"),
      "401": problem("NOT_AUTHENTICATED, SESSION_EXPIRED or TICKET_INVALID"),
      "403": problem(
        "EPISODE_LOCKED, AGE_CHECK_REQUIRED, or FORBIDDEN for a viewer who was cut off",
      ),
      "404": problem("NOT_FOUND"),
      "409": problem(
        "DOWNLOAD_PHONES: three phones hold downloads; the member phones names each with id and device",
      ),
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
      "429": problem("RATE_LIMITED"),
      "503": problem("DB_UNAVAILABLE"),
    },
  },
];
