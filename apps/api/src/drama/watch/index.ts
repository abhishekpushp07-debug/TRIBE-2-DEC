// Viewer tickets, beacons, resume and history (VD-311, VD-501 to VD-507).
import {
  answer,
  flag,
  list,
  object,
  orNull,
  problem,
  text,
  ticketHeader,
  time,
  whole,
} from "../playback";
import type { Controllers, Operation } from "../shared";
import { BeaconController } from "./beacons";
import { HistoryController } from "./history";
import { FAULTS, OUTCOMES, SIGNALS, SOURCES } from "./parse";
import { ViewerController } from "./viewer";

export const CONTROLLERS: Controllers = [ViewerController, BeaconController, HistoryController];

const TICKET = object({
  ticket: text,
  kind: { type: "string", enum: ["guest", "member"] },
  paused: flag,
  age_confirmed: flag,
  now: time,
  expires_at: time,
});
const body = (required: readonly string[], properties: Record<string, unknown>) => ({
  required: true,
  content: { "application/json": { schema: { type: "object", required, properties } } },
});
const items = (required: readonly string[], properties: Record<string, unknown>) =>
  list({ type: "object", required, properties });
const oneOf = (words: readonly string[]) => ({ type: "string", enum: words });
const SOURCE = oneOf(SOURCES);
const BEACON = items(
  ["id", "episode", "at", "play", "watched", "played", "from", "to", "stall", "source", "outcome"],
  {
    id: text,
    episode: text,
    at: whole,
    play: whole,
    watched: whole,
    played: whole,
    from: whole,
    to: whole,
    start: whole,
    waited: { ...whole, description: "from the tap to the end of a play without a picture, in ms" },
    stall: whole,
    quality: whole,
    cover: whole,
    source: SOURCE,
    first: SOURCE,
    outcome: oneOf(OUTCOMES),
    share: text,
  },
);
const SIGNAL = items(["id", "at", "kind", "drama"], {
  id: text,
  at: whole,
  kind: oneOf(SIGNALS),
  drama: text,
  episode: text,
});
const SHOWN = {
  type: "object",
  required: ["id", "at", "list", "shown"],
  properties: {
    id: text,
    at: whole,
    list: text,
    shown: items(["drama", "place"], { drama: text, place: whole, cover: whole }),
  },
};
const FAULT = items(["id", "at", "app", "kind"], {
  id: text,
  at: whole,
  app: { ...text, description: "the version that ran then" },
  kind: oneOf(FAULTS),
  place: { ...text, description: "the error and the line of our own code, never a sentence" },
});
const RECORDS = body(["sent"], {
  sent: { ...whole, description: "the phone's clock when it sends this call, in ms" },
  app: text,
  net: text,
  phone: text,
  supplier: text,
  beacons: BEACON,
  signals: SIGNAL,
  cards: SHOWN,
  faults: FAULT,
});
const STORED = object({
  accepted: whole,
  late: whole,
  dropped: whole,
  reasons: { type: "object", additionalProperties: whole },
  stop: list(text),
  every: { ...whole, description: "seconds of play until the next record of it is wanted" },
});
const CARD = object({
  id: text,
  number: whole,
  season: whole,
  title: text,
  drama: text,
  drama_title: text,
  duration_ms: orNull(whole),
  free: flag,
  position_ms: whole,
  finished: flag,
  at: time,
});
const PLACE = object({ id: text, number: whole, position_ms: whole, finished: flag });
const WHO = {
  security: [{ session: [] }, {}],
  parameters: [ticketHeader],
};
const NOBODY = {
  "401": problem("NOT_AUTHENTICATED, SESSION_EXPIRED or TICKET_INVALID"),
  "503": problem("PLAYBACK_UNAVAILABLE"),
};
const query = (name: string, required = false, schema: unknown = text) => ({
  name,
  in: "query",
  required,
  schema,
});

const AGE = { type: "object", additionalProperties: false, properties: { age_confirmed: flag } };

const MERGED = object({ moved: whole, state: { enum: ["joined", "paused", "taken"] } });

export const OPERATIONS: readonly Operation[] = [
  {
    method: "post",
    path: "/api/v1/viewer/ticket",
    operationId: "createViewerTicket",
    summary:
      "A ticket for whoever watches: the account, the guest of the old ticket, or a new guest. age_confirmed false takes a yes back",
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
      "200": answer("paused: none, ask again later; taken: the guest is another's", MERGED),
      "401": problem("NOT_AUTHENTICATED, SESSION_EXPIRED or TICKET_INVALID"),
      "429": problem("RATE_LIMITED"),
    },
  },
  {
    method: "post",
    path: "/api/v1/viewer/beacons",
    operationId: "sendWatchRecords",
    summary:
      "Up to 20 watch records, signals, faults of the app and the cards shown; 200 means stored. stop names episodes that were taken down",
    security: [],
    parameters: [{ ...ticketHeader, required: true }],
    requestBody: RECORDS,
    responses: {
      "200": answer("Stored; what was set aside is counted by reason", STORED),
      "400": problem("VALIDATION_FAILED"),
      "401": problem("TICKET_INVALID"),
      "429": problem("RATE_LIMITED"),
      "503": problem("PLAYBACK_UNAVAILABLE: keep the records and send them after Retry-After"),
    },
  },
  {
    method: "get",
    path: "/api/v1/viewer/history",
    operationId: "listHistory",
    summary: "What the viewer watched, newest first",
    ...WHO,
    parameters: [ticketHeader, query("before")],
    responses: {
      "200": answer("One page", object({ items: list(CARD), next: orNull(text) })),
      "400": problem("VALIDATION_FAILED"),
      ...NOBODY,
    },
  },
  {
    method: "delete",
    path: "/api/v1/viewer/history",
    operationId: "clearHistory",
    summary: "Clear the last hour, the last day or everything, for records still on their way too",
    ...WHO,
    parameters: [
      ticketHeader,
      query("span", false, { type: "string", enum: ["hour", "day", "all"] }),
    ],
    responses: {
      "204": { description: "Cleared" },
      "400": problem("VALIDATION_FAILED"),
      ...NOBODY,
    },
  },
  {
    method: "delete",
    path: "/api/v1/viewer/history/{id}",
    operationId: "removeFromHistory",
    summary: "Remove one episode or one whole drama from the history",
    ...WHO,
    parameters: [ticketHeader, { name: "id", in: "path", required: true, schema: text }],
    responses: { "204": { description: "Removed" }, "404": problem("NOT_FOUND"), ...NOBODY },
  },
  {
    method: "put",
    path: "/api/v1/viewer/history/paused",
    operationId: "pauseHistory",
    summary: "Pause or resume the history on every phone; with minutes the pause ends by itself",
    ...WHO,
    requestBody: body(["paused"], { paused: flag, minutes: whole }),
    responses: {
      "200": answer("The new state", object({ paused: flag, until: orNull(time) })),
      "400": problem("VALIDATION_FAILED"),
      ...NOBODY,
    },
  },
  {
    method: "get",
    path: "/api/v1/viewer/progress",
    operationId: "readProgress",
    summary: "Where the viewer stands in the episodes of one drama",
    ...WHO,
    parameters: [ticketHeader, query("drama", true)],
    responses: {
      "200": answer(
        "The places, and the episode watched last",
        object({ episodes: list(PLACE), last: orNull(text) }),
      ),
      "404": problem("NOT_FOUND"),
      ...NOBODY,
    },
  },
];
