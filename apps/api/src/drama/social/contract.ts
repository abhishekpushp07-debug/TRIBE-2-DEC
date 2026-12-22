// Short forms for the social lane's contract entries, so each endpoint reads as one line.
import type { Operation } from "../shared";

type Schema = Record<string, unknown>;
interface Spec {
  id: string;
  summary: string;
  ok: Schema;
  query?: Record<string, string>;
  /** The revision that was read goes along in If-Match. */
  match?: true;
  body?: Schema;
  refuses?: string;
}
type Route = `${"GET" | "POST" | "PUT" | "PATCH" | "DELETE"} /api/v1/${string}`;

export const text = { type: "string" };
export const flag = { type: "boolean" };
export const whole = { type: "integer" };
export const maybe = (type: string): Schema => ({ type: [type, "null"] });
export const oneOf = (...values: string[]): Schema => ({ type: "string", enum: values });
export const list = (of: Schema): Schema => ({ type: "array", items: of });
export const shape = (properties: Record<string, Schema>): Schema => ({
  type: "object",
  required: Object.keys(properties),
  additionalProperties: false,
  properties,
});
/** One page of a list; `next` goes back as `after`, null on the last page. */
export const paging = (of: Schema): Record<string, Schema> => ({
  items: list(of),
  next: maybe("string"),
});
export const page = (of: Schema): Schema => shape(paging(of));

const METHODS = {
  GET: "get",
  POST: "post",
  PUT: "put",
  PATCH: "patch",
  DELETE: "delete",
} as const;
const json = (schema: Schema) => ({ content: { "application/json": { schema } } });
const problem = (description: string) => ({
  description,
  content: { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } },
});

function entry(route: Route, spec: Spec): Operation {
  const [verb, path] = split(route);
  const inPath = [...path.matchAll(/\{(\w+)\}/gu)].map(([, name]) => ({
    name,
    in: "path",
    required: true,
    schema: text,
  }));
  const inQuery = Object.entries(spec.query ?? {}).map(([name, description]) => ({
    name,
    in: "query",
    required: false,
    description,
    schema: text,
  }));
  const match = spec.match
    ? [{ name: "If-Match", in: "header", required: true, schema: text }]
    : [];
  return {
    method: METHODS[verb],
    path,
    operationId: spec.id,
    summary: spec.summary,
    parameters: [...inPath, ...inQuery, ...match],
    ...(spec.body === undefined ? {} : { requestBody: { required: true, ...json(spec.body) } }),
    responses: {
      "200": { description: "The answer", ...json(spec.ok) },
      "404": problem("NOT_FOUND"),
      "429": problem("RATE_LIMITED"),
      ...(spec.refuses === undefined ? {} : { "4XX": problem(spec.refuses) }),
    },
  };
}
function split(route: Route): [keyof typeof METHODS, string] {
  const space = route.indexOf(" ");
  const verb = route.slice(0, space);
  const path = route.slice(space + 1);
  switch (verb) {
    case "POST":
    case "PUT":
    case "PATCH":
    case "DELETE":
      return [verb, path];
    default:
      return ["GET", path];
  }
}

/** An endpoint anyone may read: the same bytes for everyone. */
export const open = entry;
/** An endpoint that needs a live session. */
export function signed(route: Route, spec: Spec): Operation {
  const made = entry(route, spec);
  const responses = {
    ...made.responses,
    "401": problem("NOT_AUTHENTICATED or SESSION_EXPIRED"),
  };
  return { ...made, security: [{ session: [] }], responses };
}
