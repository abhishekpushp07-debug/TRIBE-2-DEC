// A small contract that holds every shape a contract of ours can have, so that the client writers are tested on all of
// them whatever routes the API has today. Its words are those of an episode page: states, marks and ratings.

type Schema = Record<string, unknown>;

export const text: Schema = { type: "string" };
export const whole: Schema = { type: "integer" };
const flag: Schema = { type: "boolean" };
const moment: Schema = { type: "string", format: "date-time" };
const maybe = (schema: Schema): Schema => ({ ...schema, type: [schema.type, "null"] });
const listOf = (items: Schema): Schema => ({ type: "array", items });
const words = (...values: string[]): Schema => ({ type: "string", enum: values });
/** A name that ends with a question mark is optional. */
export function object(fields: Record<string, Schema>): Schema {
  const names = Object.keys(fields);
  return {
    type: "object",
    required: names.filter((name) => !name.endsWith("?")),
    additionalProperties: false,
    properties: Object.fromEntries(
      Object.entries(fields).map(([name, schema]) => [name.replace("?", ""), schema]),
    ),
  };
}

const PROBLEM = object({
  type: text,
  title: text,
  status: whole,
  code: text,
  correlationId: text,
  "issues?": listOf(object({ path: text, code: text })),
});
const json = (schema: Schema) => ({ content: { "application/json": { schema } } });
const refusal = (codes: string) => ({
  description: codes,
  content: {
    "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } },
  },
});
const member = { security: [{ session: [] }] };
/** `place` with a question mark: the call may leave it out. */
const parameter = (place: string, name: string, schema: Schema) => ({
  name,
  in: place.replace("?", ""),
  required: !place.endsWith("?"),
  schema,
});
const id = parameter("path", "id", text);
const retryKey = parameter("header", "Idempotency-Key", {
  ...text,
  minLength: 8,
  maxLength: 128,
  pattern: "^[A-Za-z0-9_-]+$",
});
const ifMatch = parameter("header", "If-Match", text);
const ticket = parameter("header?", "X-Viewer-Ticket", text);

const picture = object({ base: text, expires_at: moment, "spare?": maybe(object({ base: text })) });
const episode = object({
  id: text,
  number: whole,
  title: text,
  state: words("draft", "ready", "live"),
  marks: listOf(words("violence", "fear")),
  rating: words("U", "UA13", "UA16"),
  "play?": maybe(picture),
});
const show = object({
  id: text,
  title: { ...text, description: "Shown as it is, */ also with $signs" },
  language: words("hi", "en"),
  rating: { enum: ["U", "UA13", "UA16", null], type: ["string", "null"] },
  score: { type: "number" },
  free: { ...flag, const: true },
  first_day: { type: "string", format: "date" },
  published_at: maybe(moment),
  poster: maybe(picture),
  manifest: { type: "object" },
  counts: { type: "object", additionalProperties: whole },
  reply: { anyOf: [object({ text, "by?": maybe(object({ name: text })) }), { type: "null" }] },
  when: maybe(whole),
  episodes: listOf(episode),
});
const card = {
  oneOf: [
    object({ kind: { ...text, const: "show" }, id: text, title: text }),
    object({ kind: { ...text, const: "channel" }, handle: text, "about?": text }),
  ],
};
const months = { anyOf: [3, 18, 36].map((value) => ({ type: "number", const: value })) };
const edit = object({
  "title?": { ...text, maxLength: 80 },
  "about?": { ...maybe(text), maxLength: 500 },
  "rating?": words("U", "UA13", "UA16"),
  "months?": { anyOf: [months, { type: "null" }] },
  "names?": { type: "object", additionalProperties: text },
});
const made = object({
  title: text,
  language: words("hi", "en"),
  starts_at: maybe(moment),
  total: whole,
});
const way = {
  oneOf: [
    object({ kind: { ...text, const: "bound" }, phone: text, pin: text }),
    object({ kind: { ...text, const: "code" }, challengeId: text, "shared?": flag }),
  ],
};
const forget = {
  anyOf: [object({ word: text }), object({ range: words("hour", "all"), "watched?": flag })],
};

const PATHS = {
  "/api/v1/public/shows/{id}": {
    get: {
      operationId: "getShow",
      summary: "One show with its episodes",
      security: [],
      parameters: [id],
      responses: {
        200: json(show),
        404: refusal("NOT_FOUND"),
        410: refusal("GONE with its reason"),
      },
    },
  },
  "/api/v1/public/shows": {
    get: {
      operationId: "listShows",
      parameters: [
        parameter("query", "language", words("hi", "en")),
        parameter("query?", "after", { ...whole, minimum: 0 }),
        parameter("query?", "read_at", text),
        parameter("query?", "complete", flag),
      ],
      responses: {
        200: json(object({ shows: listOf(card), next: maybe(text), as_of: moment })),
        "4XX": refusal("VALIDATION_FAILED"),
        503: {
          ...refusal("DB_UNAVAILABLE"),
          headers: { "Retry-After": { required: true, schema: { ...whole, const: 5 } } },
        },
      },
    },
  },
  "/api/v1/shows": {
    post: {
      operationId: "createShow",
      ...member,
      parameters: [retryKey],
      requestBody: { required: true, ...json(made) },
      responses: { 201: json(show), 400: refusal("VALIDATION_FAILED") },
    },
  },
  "/api/v1/shows/{id}": {
    patch: {
      operationId: "editShow",
      ...member,
      parameters: [id, ifMatch],
      requestBody: { required: true, ...json(edit) },
      responses: { 200: json(show), 412: refusal("REVISION_CHANGED") },
    },
    delete: {
      operationId: "removeShow",
      ...member,
      parameters: [id],
      responses: { 204: { description: "Removed" }, 404: refusal("NOT_FOUND") },
    },
  },
  "/api/v1/shows/{id}/file": {
    get: {
      operationId: "getShowFile",
      ...member,
      parameters: [id],
      responses: {
        200: { content: { "application/zip": { schema: { ...text, format: "binary" } } } },
        404: refusal("NOT_FOUND"),
      },
    },
    put: {
      operationId: "putShowFile",
      ...member,
      parameters: [id],
      requestBody: {
        required: true,
        content: { "application/octet-stream": { schema: { ...text, format: "binary" } } },
      },
      responses: { 200: json(object({ bytes: whole })), 404: refusal("NOT_FOUND") },
    },
  },
  "/api/v1/enter": {
    post: {
      operationId: "enter",
      requestBody: { required: true, ...json(way) },
      responses: {
        200: json(object({ sessionToken: text })),
        401: refusal("PIN_WRONG with triesLeft"),
      },
    },
  },
  "/api/v1/me/searches/forget": {
    post: {
      operationId: "forgetSearches",
      ...member,
      requestBody: { required: true, ...json(forget) },
      responses: { 204: { description: "Forgotten" }, 401: refusal("SESSION_EXPIRED") },
    },
  },
  "/api/v1/viewer/ticket": {
    post: {
      operationId: "createTicket",
      security: [{ session: [] }, {}],
      parameters: [ticket],
      requestBody: { required: false, ...json(object({ "age_confirmed?": flag })) },
      responses: { 200: json(object({ ticket: text })), 401: refusal("TICKET_INVALID") },
    },
  },
};

/** Typed loosely: a test changes it to something that the writers must refuse. */
export interface Document {
  openapi: string;
  info: Schema;
  paths: Record<string, Record<string, Schema>>;
  components: { schemas: Record<string, Schema> };
}

export const fixture = (): Document =>
  structuredClone({
    openapi: "3.1.0",
    info: { title: "Every shape", version: "1" },
    paths: PATHS,
    components: { schemas: { Problem: PROBLEM } },
  });
