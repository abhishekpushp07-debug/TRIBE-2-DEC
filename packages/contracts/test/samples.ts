// Answers and bodies made from the contract: whatever the contract allows, some sample holds.
import type { Json, ObjectShape, Shape } from "../../../scripts/contracts/schema.ts";

const TEXTS = [String.raw`नमस्ते "फिर" \ $id`, "line\nbreak\ttab \u2028 \u0001", "😀 é", ""];
const WHOLES = [0, -7, 42, Number.MAX_SAFE_INTEGER];

/** An even turn holds everything the shape can have, an odd one leaves out what it may. Turns go through the lists. */
export function sample(shape: Shape, turn: number): Json {
  const full = turn % 2 === 0;
  const pick = (values: readonly Json[]) => values[Math.floor(turn / 2) % values.length] ?? null;
  switch (shape.kind) {
    case "text":
      return pick(TEXTS);
    case "moment":
      return pick(["2026-12-22T18:30:00.000Z", "2026-12-23T00:00:00+05:30"]);
    case "day":
      return "1990-05-14";
    case "integer":
      return pick(WHOLES);
    case "number":
      return pick([0.5, 3, -12.75]);
    case "boolean":
      return full;
    case "json":
      return full ? { widths: [360, 720.5], inner: { ok: null, on: true } } : {};
    case "binary":
      return "PK";
    case "const":
      return shape.value;
    case "enum":
      return pick(shape.values);
    case "list":
      return full ? [sample(shape.of, turn), sample(shape.of, turn + 3)] : [];
    case "map":
      return full ? { one: sample(shape.of, turn), दो: sample(shape.of, turn + 2) } : {};
    case "maybe":
      return full ? sample(shape.of, turn) : null;
    case "object":
      return sampleObject(shape, turn);
    case "choice":
      return sampleObject(optionOf(shape.options, turn), turn);
  }
}

const optionOf = (options: readonly { shape: ObjectShape }[], turn: number): ObjectShape =>
  options[Math.floor(turn / 2) % options.length]?.shape ?? { kind: "object", fields: [] };

function sampleObject({ fields }: ObjectShape, turn: number): Json {
  const held = fields.filter((field) => field.required || turn % 2 === 0);
  return Object.fromEntries(held.map((field) => [field.name, sample(field.shape, turn)]));
}

/** So many turns that every word of every list and every option of every union was there. */
export const turns = (shapes: readonly Shape[]): number => 2 * Math.max(2, ...shapes.map(longest));

const longest = (shape: Shape): number =>
  Math.max(lengthOf(shape), ...inside(shape).map((inner) => longest(inner)));

function lengthOf(shape: Shape): number {
  if ("values" in shape) return shape.values.length;
  return "options" in shape ? shape.options.length : 0;
}

function inside(shape: Shape): readonly Shape[] {
  if ("of" in shape) return [shape.of];
  if ("fields" in shape) return shape.fields.map((field) => field.shape);
  return "options" in shape ? shape.options.map((option) => option.shape) : [];
}
