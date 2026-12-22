// What an app that is in people's hands would run into when the server moves from one contract to another. New routes,
// fields, words and optional inputs are fine; everything that such an app sends or reads must stay as it was.
import { broken } from "./break-rules.ts";
import { sessionOf } from "./model.ts";
import { type Json, type JsonObject, list, record, text } from "./schema.ts";

/** One line for each broken promise: the route, the place in it, and what happened there. */
export function breaks(before: unknown, after: unknown): string[] {
  const now = routes(after);
  return [...routes(before)].flatMap(([route, operation]) => {
    const next = now.get(route);
    if (next === undefined) return [`${route}: is gone`];
    return compare(operation, next).map((line) => `${route} ${line}`);
  });
}

function routes(document: unknown): Map<string, JsonObject> {
  const paths = record(record(document, "contract").paths, "paths");
  return new Map(
    Object.entries(paths).flatMap(([path, item]) =>
      Object.entries(record(item, path)).map(([method, operation]) => {
        const route = `${method.toUpperCase()} ${path}`;
        return [route, record(operation, route)] as const;
      }),
    ),
  );
}

function compare(before: JsonObject, now: JsonObject): string[] {
  const lines = [
    ...broken(sent(before), sent(now), { at: "", side: "request" }),
    ...broken(answers(before), answers(now), { at: "", side: "answer" }),
  ];
  const [was, is] = [before, now].map((one) => sessionOf(one.security ?? [], "security"));
  if (is === "always" && was !== is) lines.push("session: is needed now");
  if (before.summary !== now.summary) lines.push("summary: another meaning");
  return lines;
}

/** Everything that a call sends, as the fields of one object. */
function sent(operation: JsonObject): JsonObject {
  const parameters = list(operation.parameters ?? [], "parameters").map((one) =>
    record(one, "parameter"),
  );
  const fields = parameters.map((one) => ({
    name: `${text(one.in, "parameter")} ${text(one.name, "parameter")}`,
    required: one.required === true,
    schema: { ...record(one.schema, "parameter"), description: one.description },
  }));
  if (operation.requestBody !== undefined) {
    const { required, content } = record(operation.requestBody, "body");
    for (const [name, schema] of contents(content))
      fields.push({ name: `body ${name}`, required: required === true, schema });
  }
  return {
    type: "object",
    required: fields.filter((field) => field.required).map((field) => field.name),
    properties: Object.fromEntries(fields.map(({ name, schema }) => [name, schema])),
  };
}

/**
 * Everything that can come back, as the fields of one object: a status that goes is a field that goes. The words beside
 * a refusal name its codes, and an app acts on them.
 */
function answers(operation: JsonObject): JsonObject {
  const responses = Object.entries(record(operation.responses, "responses"));
  const fields = responses.flatMap(([status, response]) => {
    const { content, description } = record(response, status);
    if (/^[45]/u.test(status)) {
      const codes = text(description, status).match(/\b[A-Z][A-Z_]{3,}\b/gu) ?? [];
      return [status, ...codes.map((code) => `${status} ${code}`)].map(
        (name) => [name, {}] as const,
      );
    }
    const said = contents(content).map(([name, schema]) => [`${status} ${name}`, schema] as const);
    return [[status, { description }] as const, ...said];
  });
  return {
    type: "object",
    required: fields.map(([name]) => name),
    properties: Object.fromEntries(fields),
  };
}

function contents(
  content: Json | undefined,
): [string, JsonObject & { description: Json | undefined }][] {
  return Object.entries(record(content ?? {}, "content")).map(([media, one]) => {
    const schema = record(record(one, media).schema, media);
    return [media.replace("application/", ""), { ...schema, description: schema.description }];
  });
}
