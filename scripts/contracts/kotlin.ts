// The Kotlin files that are made from the contract. The hand-written part of the client stands beside them in
// packages/contracts/src/kotlin.
import { isDeepStrictEqual } from "node:util";
import { writeApi } from "./kotlin-api.ts";
import { HEAD, writeTypes } from "./kotlin-types.ts";
import { readContract } from "./model.ts";
import { nameTypes } from "./names.ts";
import { type Json, type JsonObject, list, record } from "./schema.ts";

/** Each file by its name. `codes` are the error codes of packages/policy. */
export function writeKotlin(document: unknown, codes: readonly string[]): Map<string, string> {
  const operations = readContract(document);
  const names = nameTypes(operations);
  return new Map([
    ["Api.kt", writeApi(operations, names)],
    ["Types.kt", writeTypes(names)],
    ["ProblemCode.kt", writeCodes(codes)],
    ["IdempotencyKey.kt", generateKeyValidator(document)],
  ]);
}

function writeCodes(codes: readonly string[]): string {
  return `${HEAD}
/** What went wrong. The app has a sentence of its own for each; the server's title is English and is never shown. */
enum class ProblemCode {
${codes.map((code) => `    ${code},\n`).join("")}
    /** Came after this app, or from something in front of the server. */
    UNKNOWN,
}
`;
}

function invalidHeader(): never {
  throw new Error("Inconsistent or unsupported Idempotency-Key header contract.");
}

function keyHeaders(document: unknown): JsonObject[] {
  const paths = record(record(document, "contract").paths, "paths");
  const operations = Object.values(paths).flatMap((item) => Object.values(record(item, "path")));
  return operations.flatMap((operation) => {
    const { parameters } = record(operation, "operation");
    if (parameters === undefined) return [];
    const headers = list(parameters, "parameters").map((one) => record(one, "parameter"));
    return headers.filter((one) => one.name === "Idempotency-Key");
  });
}

function bound(value: Json | undefined): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) return invalidHeader();
  return value < 1 || value > 1024 ? invalidHeader() : value;
}

export function generateKeyValidator(document: unknown): string {
  const headers = keyHeaders(document);
  const [first] = headers;
  if (first === undefined || !headers.every((item) => isDeepStrictEqual(item, first)))
    return invalidHeader();
  if (first.in !== "header" || first.required !== true) invalidHeader();
  const shape = record(first.schema, "Idempotency-Key");
  const min = bound(shape.minLength);
  const max = bound(shape.maxLength);
  if (min > max || shape.type !== "string") invalidHeader();
  // Never interpolate a schema's regular expression into Kotlin without checking the dialect.
  if (shape.pattern !== "^[A-Za-z0-9_-]+$") invalidHeader();
  return `${HEAD}
private val keyAlphabet = Regex("${shape.pattern}")

fun isIdempotencyKey(value: String?): Boolean =
    value != null && value.length in ${min}..${max} && keyAlphabet.matches(value)
`;
}
