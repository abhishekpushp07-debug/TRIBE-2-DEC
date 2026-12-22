// Reads the whole contract, operation by operation, for the Kotlin and the TypeScript client.
import {
  isObject,
  type Json,
  type JsonObject,
  only,
  readShape,
  record,
  refuse,
  type Shape,
  text,
  list,
} from "./schema.ts";

/** What a call sends beside its body. */
export interface Input {
  readonly name: string;
  readonly place: "path" | "query" | "header";
  readonly required: boolean;
  readonly shape: Shape;
  readonly note: string;
}
export interface Body {
  readonly required: boolean;
  readonly shape: Shape;
}
export interface Operation {
  readonly id: string;
  readonly method: string;
  readonly path: string;
  readonly note: string;
  /** "never": a public answer, which does not look at who asks. */
  readonly session: "never" | "maybe" | "always";
  readonly inputs: readonly Input[];
  readonly body: Body | undefined;
  /** Undefined when the answer has no body. */
  readonly answer: Shape | undefined;
}

const words = (line: string) => new Set(line.split(" "));
const DOCUMENT = words("openapi info servers paths components security");
const METHODS = words("get put post patch delete");
const OPERATION = words(
  "operationId summary description tags security parameters requestBody responses",
);
const PARAMETER = words("name in required description schema");
const RESPONSE = words("description headers content");
const PROBLEM = "#/components/schemas/Problem";
/** What the clients read of a problem by name; every other field of it reaches the app as it came. */
const PROBLEM_FIELDS = { status: "integer", code: "string", title: "string", issues: "array" };

export function readContract(document: unknown): readonly Operation[] {
  const doc = record(document, "contract");
  only(doc, DOCUMENT, "contract");
  checkProblem(doc);
  const operations = Object.entries(record(doc.paths, "paths")).flatMap(([path, item]) => {
    const methods = record(item, path);
    only(methods, METHODS, path);
    return Object.entries(methods).map(([method, operation]) =>
      readOperation({ doc, path, method }, record(operation, `${method} ${path}`)),
    );
  });
  const ids = operations.map((operation) => operation.id);
  const twice = ids.find((id, i) => ids.indexOf(id) < i);
  if (twice !== undefined) refuse(twice, "two operations with this name");
  return operations;
}

function checkProblem(doc: JsonObject): void {
  const at = "components.schemas.Problem";
  const schemas = record(record(doc.components, "components").schemas, "components.schemas");
  const properties = record(record(schemas.Problem, at).properties, at);
  for (const [name, type] of Object.entries(PROBLEM_FIELDS)) {
    if (record(properties[name], `${at}.${name}`).type !== type)
      refuse(`${at}.${name}`, "another type");
  }
}

interface Route {
  readonly doc: JsonObject;
  readonly path: string;
  readonly method: string;
}

function readOperation({ doc, path, method }: Route, operation: JsonObject): Operation {
  const id = text(operation.operationId, `${method} ${path}`);
  only(operation, OPERATION, id);
  const parameters = operation.parameters === undefined ? [] : list(operation.parameters, id);
  const inputs = parameters.map((parameter) => readInput(record(parameter, id), id));
  const holes = [...path.matchAll(/\{([^}]+)\}/gu)].map(([, name = ""]) => name);
  const named = inputs.filter((input) => input.place === "path").map((input) => input.name);
  if (holes.toSorted().join() !== named.toSorted().join())
    refuse(id, `the path ${path} and its parameters`);
  return {
    id,
    method: method.toUpperCase(),
    path,
    note: operation.summary === undefined ? "" : text(operation.summary, id),
    session: sessionOf(operation.security ?? doc.security ?? [], id),
    inputs,
    body: operation.requestBody === undefined ? undefined : readBody(operation.requestBody, id),
    answer: readAnswers(record(operation.responses, id), id),
  };
}

/** No requirement, or an empty one beside others, lets a guest in. */
export function sessionOf(security: Json, id: string): Operation["session"] {
  const ways = list(security, `${id} security`).map((way) => record(way, `${id} security`));
  for (const way of ways) only(way, new Set(["session"]), `${id} security`);
  if (!ways.some((way) => "session" in way)) return "never";
  return ways.every((way) => "session" in way) ? "always" : "maybe";
}

function readInput(parameter: JsonObject, id: string): Input {
  const name = text(parameter.name, `${id} parameter`);
  const at = `${id} parameter ${name}`;
  only(parameter, PARAMETER, at);
  const place = parameter.in;
  if (place !== "path" && place !== "query" && place !== "header")
    return refuse(at, `a parameter in ${JSON.stringify(place)}`);
  const shape = readShape(parameter.schema, { at, side: "request" });
  if (!["text", "integer", "number", "boolean", "enum", "moment", "day"].includes(shape.kind))
    refuse(at, "a parameter that is no single value");
  return {
    name,
    place,
    required: parameter.required === true,
    shape,
    note: parameter.description === undefined ? "" : text(parameter.description, at),
  };
}

/** A file goes as its own bytes, everything else as JSON. */
const FILE = "application/octet-stream";

function readBody(body: Json, id: string): Body {
  const at = `${id} body`;
  const whole = record(body, at);
  only(whole, new Set(["required", "content", "description"]), at);
  const content = record(whole.content, at);
  if (Object.keys(content).join() === FILE)
    return { required: whole.required === true, shape: { kind: "binary" } };
  only(content, new Set(["application/json"]), at);
  const { schema } = record(content["application/json"], at);
  return { required: whole.required === true, shape: readShape(schema, { at, side: "request" }) };
}

function readAnswers(responses: JsonObject, id: string): Shape | undefined {
  const done = Object.keys(responses).filter((status) => /^2\d\d$/u.test(status));
  const [only200] = done;
  if (only200 === undefined || done.length > 1) return refuse(id, `the answers ${done.join()}`);
  for (const [status, response] of Object.entries(responses)) {
    const at = `${id} ${status}`;
    const whole = record(response, at);
    only(whole, RESPONSE, at);
    only(
      whole.headers === undefined ? {} : record(whole.headers, at),
      new Set(["Retry-After"]),
      at,
    );
    if (status !== only200) checkRefusal(whole, status, at);
  }
  return readAnswer(record(responses[only200], id).content, `${id} answer`);
}

function checkRefusal(response: JsonObject, status: string, at: string): void {
  if (!/^[45](?:\d\d|XX)$/u.test(status)) refuse(at, "this status");
  const content = record(response.content, at);
  only(content, new Set(["application/problem+json"]), at);
  const schema = record(record(content["application/problem+json"], at).schema, at);
  if (schema.$ref !== PROBLEM) refuse(at, "a refusal that is no Problem");
}

function readAnswer(content: Json | undefined, at: string): Shape | undefined {
  if (content === undefined) return undefined;
  const media = Object.entries(record(content, at));
  const [first] = media;
  if (first === undefined || media.length > 1) return refuse(at, "none or many kinds of content");
  const { schema } = record(first[1], at);
  if (first[0] === "application/json") return readShape(schema, { at, side: "answer" });
  if (isObject(schema) && schema.format === "binary") return { kind: "binary" };
  return refuse(at, `the content ${first[0]}`);
}
