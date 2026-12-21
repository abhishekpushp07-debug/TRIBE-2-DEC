// P002-A.I. This first projection deliberately accepts only public readiness.
import { isDeepStrictEqual } from "node:util";

const route = "/api/health";
const problemMedia = "application/problem+json";
const successMedia = "application/json";

function unsupported(): never {
  throw new Error("Unsupported getHealth contract. Review the public GET and response schemas.");
}

type Json = boolean | string | number | null | Json[] | JsonObject;
interface JsonObject {
  [key: string]: Json;
}

function isJson(input: unknown): input is Json {
  if (input === null) return true;
  if (typeof input !== "object") return ["string", "number", "boolean"].includes(typeof input);
  return Object.values(input).every(isJson);
}

function record(input: Json | undefined): JsonObject {
  if (input === null || typeof input !== "object" || Array.isArray(input)) unsupported();
  return input;
}

function equal(actual: unknown, expected: unknown): void {
  if (!isDeepStrictEqual(actual, expected)) unsupported();
}

function schema(response: Json | undefined, media: string): JsonObject {
  const content = record(record(response).content);
  equal(Object.keys(content), [media]);
  return record(record(content[media]).schema);
}

function fields(value: Json, names: string[]): string[] {
  const object = record(value);
  equal(object.type, "object");
  const keys = object.required;
  if (!Array.isArray(keys)) unsupported();
  equal(keys.toSorted(), names.toSorted());
  return keys.map((key: unknown) => {
    if (typeof key !== "string") unsupported();
    return key;
  });
}

function readiness(response: Json | undefined): string {
  const shape = schema(response, successMedia);
  const keys = fields(shape, ["ok", "db"]);
  equal(Object.keys(shape).toSorted(), ["additionalProperties", "properties", "required", "type"]);
  equal(shape.additionalProperties, false);
  const properties = record(shape.properties);
  equal(Object.keys(properties).toSorted(), keys.toSorted());
  for (const key of keys) equal(properties[key], { type: "boolean", const: true });
  return keys.map((key) => `fields["${key}"] == true`).join(" && ");
}

function problem(components: Json | undefined): { members: string; arguments: string } {
  const shape = record(record(record(components).schemas).Problem);
  const keys = fields(shape, ["type", "title", "status", "code", "correlationId"]);
  const properties = record(shape.properties);
  const members: string[] = [];
  const values: string[] = [];
  for (const key of keys) {
    const number = key === "status";
    equal(properties[key], { type: number ? "integer" : "string" });
    const type = number ? "Int" : "String";
    members.push(`        val ${key}: ${type},`);
    values.push(`            fields["${key}"] as? ${type} ?: return HealthResult.Invalid,`);
  }
  return { members: members.join("\n"), arguments: values.join("\n") };
}

function errorCases(responses: JsonObject): string {
  const codes = Object.keys(responses)
    .filter((status) => status !== "200")
    .toSorted();
  if (!codes.includes("503")) unsupported();
  for (const code of codes) {
    if (!/^[45][0-9]{2}$/u.test(code)) unsupported();
    equal(schema(responses[code], problemMedia), { $ref: "#/components/schemas/Problem" });
  }
  return codes.join(", ");
}

function types(members: string): string {
  return `// Generated from openapi.json by npm run contract:gen.
package dev.tribe.contracts

class HealthResponse(
    val status: Int,
    val mediaType: String,
    val fields: Map<String, *>,
)

sealed interface HealthResult {
    object Ready : HealthResult
    object Invalid : HealthResult
    class Problem(
${members}
    ) : HealthResult
}
`;
}

export function generateHealth(document: unknown): string {
  if (!isJson(document)) unsupported();
  const doc = record(document);
  const path = record(record(doc.paths)[route]);
  const operation = record(path.get);
  if (operation.operationId !== "getHealth") unsupported();
  equal(operation.security ?? doc.security ?? [], []);
  equal(path.parameters ?? [], []);
  equal(operation.parameters ?? [], []);
  equal(operation.requestBody, undefined);
  const responses = record(operation.responses);
  const ready = readiness(responses["200"]);
  const error = problem(doc.components);
  return `${types(error.members)}
class HealthClient(private val get: suspend (path: String) -> HealthResponse) {
    suspend fun ${operation.operationId}(): HealthResult {
        val response = get("${route}")
        val media = response.mediaType.substringBefore(';').trim().lowercase()
        val fields = response.fields
        return when (response.status) {
            200 -> if (media == "${successMedia}" && fields.size == 2 &&
                ${ready}
            ) HealthResult.Ready else HealthResult.Invalid
            ${errorCases(responses)} -> if (media == "${problemMedia}") {
                problem(response)
            } else HealthResult.Invalid
            else -> HealthResult.Invalid
        }
    }

    private fun problem(response: HealthResponse): HealthResult {
        val fields = response.fields
        if (fields["status"] != response.status) return HealthResult.Invalid
        return HealthResult.Problem(
${error.arguments}
        )
    }
}
`;
}
