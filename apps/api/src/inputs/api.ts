// D-184. The public header and server check share one definition.
const alphabet = /^[A-Za-z0-9_-]+$/u;
const schema = Object.freeze({
  type: "string",
  minLength: 8,
  maxLength: 128,
  pattern: alphabet.source,
});

export const idempotencyHeader = Object.freeze({
  name: "Idempotency-Key",
  in: "header",
  required: true,
  schema,
});

export function isIdempotencyKey(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const validLength = value.length >= schema.minLength && value.length <= schema.maxLength;
  return validLength && alphabet.test(value);
}
