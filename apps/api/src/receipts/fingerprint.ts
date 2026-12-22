import { hash } from "node:crypto";
import { types } from "node:util";

function invalid(): never {
  throw new TypeError("Expected a JSON body with at most 64 nested containers");
}

function scalar(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  return invalid();
}

// Read data properties only. Never pass a container to JSON.stringify or invoke a getter.
function member(container: object, name: string, depth: number): string {
  const field = Object.getOwnPropertyDescriptor(container, name);
  if (field?.enumerable !== true || !Object.hasOwn(field, "value")) return invalid();
  return encode(field.value, depth + 1);
}

function encode(value: unknown, depth: number): string {
  if (value === null || typeof value !== "object") return scalar(value);
  // Also bounds cycles without excluding an object used twice in an acyclic payload.
  if (depth >= 64 || types.isProxy(value)) return invalid();
  const count = Reflect.ownKeys(value).length;
  if (Array.isArray(value)) {
    if (count !== value.length + 1) return invalid();
    const items = Array.from({ length: value.length }, (_, i) => member(value, String(i), depth));
    return "[" + items.join(",") + "]";
  }
  return record(value, count, depth);
}

function record(value: object, count: number, depth: number): string {
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return invalid();
  const names = Object.keys(value);
  if (names.length !== count) return invalid();
  // Serialize sorted names directly so integer-like keys keep lexical order.
  const fields = names.sort().map((key) => JSON.stringify(key) + ":" + member(value, key, depth));
  return "{" + fields.join(",") + "}";
}

export function fingerprint(body: unknown): string {
  return hash("sha256", encode(body, 0), "hex");
}
