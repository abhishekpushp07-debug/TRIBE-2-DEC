// The contract of the catalogue: one line per endpoint. What follows from the route alone (path members, the session, the
// Idempotency-Key of a POST, the If-Match of a PATCH or DELETE and their refusals) is added here once.
import { ERROR_CODES, type ErrorCode } from "@tribe/policy";
import { ChannelEdit, ChannelInput } from "@tribe/validators";
import { idempotencyHeader } from "../../inputs/api";
import type { Operation } from "../shared";

type Schema = Record<string, unknown>;
interface Line {
  readonly id: string;
  readonly summary: string;
  readonly ok: Schema;
  readonly status?: "200" | "201";
  readonly body?: { toJSONSchema(options: { io: "input" }): Schema };
  /** The query member that continues a list. */
  readonly after?: Schema;
  readonly refuses?: readonly ErrorCode[];
}

const str = { type: "string" };
const int = { type: "integer" };
const bool = { type: "boolean" };
const time = { type: "string", format: "date-time" };
const orNull = (schema: { type: string }): Schema => ({ ...schema, type: [schema.type, "null"] });
const list = (items: Schema): Schema => ({ type: "array", items });
const object = (properties: Record<string, Schema>): { type: string } & Schema => ({
  type: "object",
  required: Object.keys(properties),
  additionalProperties: false,
  properties,
});
const json = (schema: Schema): Schema => ({ content: { "application/json": { schema } } });

function refusals(codes: readonly ErrorCode[]): Operation["responses"] {
  const schema = { $ref: "#/components/schemas/Problem" };
  const answers: Operation["responses"] = {};
  for (const { status } of codes.map((code) => ERROR_CODES[code])) {
    const same = codes.filter((code) => ERROR_CODES[code].status === status);
    const description = [...new Set(same)].join(" or ");
    answers[status] = { description, content: { "application/problem+json": { schema } } };
  }
  return answers;
}

type Method = "get" | "post" | "patch" | "delete";
interface Standard {
  readonly parameters: readonly unknown[];
  readonly refuses: readonly ErrorCode[];
}
const ifMatch: Standard = {
  parameters: [{ name: "If-Match", in: "header", required: true, schema: str }],
  refuses: ["PRECONDITION_REQUIRED", "REVISION_CHANGED"],
};
const STANDARD: Readonly<Record<Method, Standard>> = {
  get: { parameters: [], refuses: [] },
  post: {
    parameters: [idempotencyHeader],
    refuses: ["IDEMPOTENCY_KEY_REQUIRED", "IDEMPOTENCY_CONFLICT"],
  },
  patch: ifMatch,
  delete: ifMatch,
};
const SIGNED_IN: readonly ErrorCode[] = ["NOT_AUTHENTICATED", "SESSION_EXPIRED"];

/** What the caller sends beside the path and the standard headers. */
function sent({ body, after }: Line) {
  const parameters = after ? [{ name: "after", in: "query", required: false, schema: after }] : [];
  const refuses: ErrorCode[] = (body ?? after) ? ["VALIDATION_FAILED"] : [];
  if (!body) return { parameters, refuses };
  const schema = body.toJSONSchema({ io: "input" });
  delete schema.$schema; // the surrounding document supplies the dialect
  return { parameters, refuses, requestBody: { required: true, ...json(schema) } };
}

function operation(method: Method, path: string, line: Line): Operation {
  const members = [...path.matchAll(/\{(\w+)\}/gu)].map(([, name]) => ({
    name,
    in: "path",
    required: true,
    schema: str,
  }));
  const { parameters, refuses, ...request } = sent(line);
  const standard = STANDARD[method];
  const open = path.startsWith("/api/v1/public/");
  const identity = open ? [] : SIGNED_IN;
  const codes = [refuses, standard.refuses, identity, line.refuses ?? []].flat();
  return {
    method,
    path,
    operationId: line.id,
    summary: line.summary,
    parameters: [...members, ...standard.parameters, ...parameters],
    ...(open ? {} : { security: [{ session: [] }] }),
    ...request,
    responses: {
      [line.status ?? "200"]: { description: line.summary, ...json(line.ok) },
      ...refusals([...codes, "RATE_LIMITED", "DB_UNAVAILABLE"]),
    },
  };
}

const Channel = object({
  id: str,
  handle: str,
  name: str,
  bio: str,
  state: { type: "string", enum: ["active", "suspended", "closed"] },
  revision: int,
  created_at: time,
});
const Play = object({ base: str, file: str, query: str, expires_at: time });
const Shown = object({ manifest: { type: "object" }, play: orNull(Play) });
const DramaCard = object({
  id: str,
  title: str,
  language: str,
  genres: list(str),
  rating: str,
  ai_made: bool,
  completed: bool,
  published_at: time,
  cover: orNull(Shown),
});
const ChannelPage = object({
  id: str,
  handle: {
    type: "string",
    description: "The current handle, also when an older one was asked for",
  },
  name: str,
  bio: str,
  drama_count: int,
  dramas: list(DramaCard),
  next: orNull(str),
});

const channels = [
  operation("get", "/api/v1/me/channel", {
    id: "getMyChannel",
    summary: "The caller's channel",
    ok: Channel,
    refuses: ["NOT_FOUND"],
  }),
  operation("post", "/api/v1/me/channel", {
    id: "createChannel",
    summary: "Make the caller's one channel and claim its handle",
    body: ChannelInput,
    status: "201",
    ok: Channel,
    refuses: ["CHANNEL_EXISTS", "HANDLE_TAKEN"],
  }),
  operation("patch", "/api/v1/me/channel", {
    id: "editChannel",
    summary: "Change the name, the text or the handle; an old handle keeps pointing here",
    body: ChannelEdit,
    ok: Channel,
    refuses: ["NOT_FOUND", "HANDLE_TAKEN", "MOVE_REFUSED"],
  }),
  operation("get", "/api/v1/public/channels/{handle}", {
    id: "getPublicChannel",
    summary: "A channel and 30 of its released dramas, newest first",
    after: str,
    ok: ChannelPage,
    refuses: ["NOT_FOUND"],
  }),
];

export const OPERATIONS: readonly Operation[] = channels;
