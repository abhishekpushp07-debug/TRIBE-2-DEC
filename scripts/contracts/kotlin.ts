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

// Only the 503 delay has a field on the transport. A reference can hide a requirement.
function optionalHeaders(response: Json | undefined): void {
  const headers = record(response).headers;
  if (headers === undefined) return;
  for (const entry of Object.values(record(headers))) {
    const header = record(entry);
    equal(header.$ref, undefined);
    if (header.required !== undefined) equal(header.required, false);
  }
}

function readiness(response: Json | undefined): string {
  optionalHeaders(response);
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
    const value = number
      ? "response.status"
      : `fields["${key}"] as? String ?: return HealthResult.Invalid`;
    values.push(`            ${value},`);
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
    if (code !== "503") optionalHeaders(responses[code]);
    equal(schema(responses[code], problemMedia), { $ref: "#/components/schemas/Problem" });
  }
  return codes.join(", ");
}

function retryDelay(response: Json | undefined): string {
  const headers = record(record(response).headers);
  const seconds = record(record(headers["Retry-After"]).schema).const;
  if (typeof seconds !== "number" || !Number.isInteger(seconds)) unsupported();
  if (seconds < 1 || seconds > 2_147_483_647) unsupported();
  equal(headers, {
    "Retry-After": { required: true, schema: { type: "integer", const: seconds } },
  });
  return `        var retryAfterSeconds: Int? = null
        if (response.status == 503) {
            if (response.retryAfter?.trim(' ', '\\t')?.trimStart('0') != "${seconds}") {
                return HealthResult.Invalid
            }
            retryAfterSeconds = ${seconds}
        }`;
}

function types(members: string): string {
  return `// Generated from openapi.json by npm run contract:gen.
package dev.tribe.contracts

class HealthResponse(
    val status: Int,
    val mediaType: String,
    val fields: Map<String, *>,
    val retryAfter: String? = null,
)

sealed interface HealthResult {
    object Ready : HealthResult
    object Invalid : HealthResult
    class Problem(
${members}
        val retryAfterSeconds: Int? = null,
    ) : HealthResult
}
`;
}

function emptyOrAbsent(value: Json | undefined): void {
  if (value !== undefined) equal(value, []);
}

// The generated transport sends only the path. References can hide additional inputs.
function publicGet(doc: JsonObject): JsonObject {
  const path = record(record(doc.paths)[route]);
  const operation = record(path.get);
  equal(path.$ref, undefined);
  equal(operation.$ref, undefined);
  equal(path.requestBody, undefined);
  equal(operation.requestBody, undefined);
  emptyOrAbsent(path.parameters);
  emptyOrAbsent(operation.parameters);
  equal(path.security, undefined);
  if (doc.security !== undefined && !Array.isArray(doc.security)) unsupported();
  emptyOrAbsent(operation.security === undefined ? doc.security : operation.security);
  return operation;
}

export function generateHealth(document: unknown): string {
  if (!isJson(document)) unsupported();
  const doc = record(document);
  const operation = publicGet(doc);
  if (operation.operationId !== "getHealth") unsupported();
  const responses = record(operation.responses);
  const error = problem(doc.components);
  return `${types(error.members)}
class HealthClient(private val get: suspend (path: String) -> HealthResponse) {
    suspend fun ${operation.operationId}(): HealthResult {
        val response = get("${route}")
        val media = response.mediaType.substringBefore(';').trim().lowercase()
        val fields = response.fields
        return when (response.status) {
            200 -> if (media == "${successMedia}" && fields.size == 2 &&
                ${readiness(responses["200"])}
            ) HealthResult.Ready else HealthResult.Invalid
            ${errorCases(responses)} -> if (media == "${problemMedia}") {
                problem(response)
            } else HealthResult.Invalid
            else -> HealthResult.Invalid
        }
    }

    private fun problem(response: HealthResponse): HealthResult {
        val fields = response.fields
        if ((fields["status"] as? Int) != response.status) return HealthResult.Invalid
${retryDelay(responses["503"])}
        return HealthResult.Problem(
${error.arguments}
            retryAfterSeconds,
        )
    }
}
`;
}

function invalidHeader(): never {
  throw new Error("Inconsistent or unsupported Idempotency-Key header contract.");
}

function commandHeaders(document: unknown): JsonObject[] {
  if (!isJson(document)) invalidHeader();
  const paths = record(record(document).paths);
  const operations = Object.values(paths).flatMap((item) => Object.values(record(item)));
  const headers: JsonObject[] = [];
  for (const operation of operations) {
    const parameters = record(operation).parameters ?? [];
    if (!Array.isArray(parameters)) invalidHeader();
    const matches = parameters.map(record).filter((p) => p.name === "Idempotency-Key");
    if (matches.length > 1) invalidHeader();
    headers.push(...matches);
  }
  return headers;
}

function bound(value: Json | undefined): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) invalidHeader();
  if (value < 1 || value > 1024) invalidHeader();
  return value;
}

export function generateKeyValidator(document: unknown): string {
  const headers = commandHeaders(document);
  const first = headers[0];
  if (first === undefined || !headers.every((item) => isDeepStrictEqual(item, first))) {
    invalidHeader();
  }
  if (first.in !== "header" || first.required !== true) invalidHeader();
  const shape = record(first.schema);
  const min = bound(shape.minLength);
  const max = bound(shape.maxLength);
  if (min > max || shape.type !== "string") invalidHeader();
  // Never interpolate a schema's regular expression into Kotlin without checking the dialect.
  if (shape.pattern !== "^[A-Za-z0-9_-]+$") invalidHeader();
  return `// Generated from openapi.json by npm run contract:gen.
package dev.tribe.contracts

private val keyAlphabet = Regex("${shape.pattern}")

fun isIdempotencyKey(value: String?): Boolean =
    value != null && value.length in ${min}..${max} && keyAlphabet.matches(value)
`;
}
