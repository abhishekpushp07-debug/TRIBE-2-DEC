// How one line of the contract is written. What follows from the route alone (path members, the session, the
// Idempotency-Key of a POST, the If-Match of a PATCH or DELETE and their refusals) is added here once.
import { ERROR_CODES, type ErrorCode } from "@tribe/policy";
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

export const str = { type: "string" };
export const int = { type: "integer" };
export const bool = { type: "boolean" };
export const time = { type: "string", format: "date-time" };
export const orNull = (schema: { type: string }): Schema => ({
  ...schema,
  type: [schema.type, "null"],
});
export const list = (items: Schema): Schema => ({ type: "array", items });
export const object = (properties: Record<string, Schema>): { type: string } & Schema => ({
  type: "object",
  required: Object.keys(properties),
  additionalProperties: false,
  properties,
});
/** Where a package plays: playback/play.ts makes it. */
export const Play = object({
  base: str,
  file: str,
  query: str,
  expires_at: time,
  spare: orNull(object({ base: str, query: str })),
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

export function operation(method: Method, path: string, line: Line): Operation {
  const members = [...path.matchAll(/\{(\w+)\}/gu)].map(([, name]) => ({
    name,
    in: "path",
    required: true,
    schema: str,
  }));
  const { parameters, refuses, ...request } = sent(line);
  const standard = STANDARD[method];
  const open = /^\/api\/v1\/(?:public|grown)\//u.test(path);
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
