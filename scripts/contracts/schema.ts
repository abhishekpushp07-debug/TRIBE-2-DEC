// Reads one JSON schema of our contract into a shape that the client writers know. A keyword or a combination they do
// not know stops the build with its place: a guess here would be a wrong type on every phone.

export type Constant = string | number | boolean;
export type Json = boolean | string | number | null | readonly Json[] | JsonObject;
export interface JsonObject {
  readonly [key: string]: Json | undefined;
}
type Plain = "text" | "moment" | "day" | "integer" | "number" | "boolean" | "json" | "binary";
export type Shape =
  | { readonly kind: Plain }
  | { readonly kind: "const"; readonly value: Constant }
  | EnumShape
  | { readonly kind: "list" | "map" | "maybe"; readonly of: Shape }
  | ObjectShape
  | ChoiceShape;
/** Who writes a value: the server an answer, the app a request. A later server may send a value that no app knows. */
export type Side = "answer" | "request";
export interface EnumShape {
  readonly kind: "enum";
  readonly side: Side;
  readonly values: readonly (string | number)[];
}
export interface ObjectShape {
  readonly kind: "object";
  readonly fields: readonly Field[];
}
export interface Field {
  readonly name: string;
  readonly required: boolean;
  readonly shape: Shape;
  readonly note: string;
}
export interface ChoiceShape {
  readonly kind: "choice";
  readonly side: Side;
  /** The field whose fixed text tells the options apart. Without one, each option has a field of its own. */
  readonly tag: string | undefined;
  readonly options: readonly Option[];
}
/** `label` is the text of the tag, or the name of the option's own field. */
export interface Option {
  readonly label: string;
  readonly shape: ObjectShape;
}
/** Where a schema stands, for the message. */
export interface Place {
  readonly at: string;
  readonly side: Side;
}

const TYPE_WORDS = ["type", "format", "properties", "required", "additionalProperties", "items"];
// These narrow what the server takes and change no type. The server names a broken rule itself.
const LIMITS = ["minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems", "pattern"];
const WORDS = new Set([...TYPE_WORDS, ...LIMITS, "enum", "const", "description", "default"]);
const CHOICE_WORDS = new Set(["anyOf", "oneOf", "description", "default"]);
const FORMATS = new Map<Json | undefined, Shape>([
  [undefined, { kind: "text" }],
  ["uuid", { kind: "text" }],
  ["email", { kind: "text" }],
  ["date-time", { kind: "moment" }],
  ["date", { kind: "day" }],
]);

export function refuse(at: string, what: string): never {
  throw new Error(`${at}: ${what}. Teach scripts/contracts this first`);
}

export function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function record(value: unknown, at: string): JsonObject {
  return isObject(value) ? value : refuse(at, "an object is missing");
}

const isList = (value: unknown): value is readonly Json[] => Array.isArray(value);

export function list(value: Json | undefined, at: string): readonly Json[] {
  return isList(value) ? value : refuse(at, "a list is missing");
}

export function text(value: Json | undefined, at: string): string {
  return typeof value === "string" ? value : refuse(at, "a text is missing");
}

/** Refuses a word that the writers would drop in silence. */
export function only(value: JsonObject, known: ReadonlySet<string>, at: string): void {
  const odd = Object.keys(value).find((key) => !known.has(key));
  if (odd !== undefined) refuse(at, `the word ${odd}`);
}

export function readShape(schema: Json | undefined, place: Place): Shape {
  const s = record(schema, place.at);
  if ("anyOf" in s || "oneOf" in s) return readUnion(s, place);
  only(s, WORDS, place.at);
  const types = typesOf(s, place.at);
  const [type, ...more] = types.filter((one) => one !== "null");
  if (more.length > 0) refuse(place.at, `the types ${JSON.stringify(types)}`);
  const shape = readPlain(s, text(type, place.at), place);
  return types.includes("null") ? { kind: "maybe", of: shape } : shape;
}

/** A fixed text and a list of texts may leave out their type. */
function typesOf(s: JsonObject, at: string): readonly Json[] {
  if (s.type !== undefined) return isList(s.type) ? s.type : [s.type];
  const values = s.enum === undefined ? [s.const ?? null] : list(s.enum, at);
  const types = new Set(values.map((value) => (value === null ? "null" : typeof value)));
  return types.has("string") ? [...types] : refuse(at, "a schema without a type");
}

function readPlain(s: JsonObject, type: string, place: Place): Shape {
  if (s.enum !== undefined) return readEnum(list(s.enum, place.at), place);
  // What the app sends is fixed; what it reads may be another value after an update of the server.
  if (s.const !== undefined && place.side === "request")
    return { kind: "const", value: fixed(s.const, place) };
  switch (type) {
    case "string":
      return FORMATS.get(s.format) ?? refuse(place.at, `the format ${JSON.stringify(s.format)}`);
    case "integer":
    case "number":
    case "boolean":
      return { kind: type };
    case "array":
      return { kind: "list", of: readShape(s.items, { ...place, at: `${place.at}[]` }) };
    case "object":
      return readObject(s, place);
    default:
      return refuse(place.at, `the type ${type}`);
  }
}

function fixed(value: Json, place: Place): Constant {
  return typeof value === "object" ? refuse(place.at, "a fixed value of this type") : value;
}

function readEnum(listed: readonly Json[], place: Place): Shape {
  const values = listed.filter((value) => value !== null);
  if (values.every((value) => typeof value === "string"))
    return { kind: "enum", side: place.side, values };
  if (!values.every((value) => typeof value === "number"))
    return refuse(place.at, "a list of mixed values");
  if (place.side === "request") return { kind: "enum", side: place.side, values };
  return { kind: values.every(Number.isInteger) ? "integer" : "number" };
}

function readObject(s: JsonObject, place: Place): Shape {
  const more = s.additionalProperties;
  if (s.properties === undefined) {
    if (!isObject(more)) return { kind: "json" };
    return { kind: "map", of: readShape(more, { ...place, at: `${place.at}.*` }) };
  }
  if (isObject(more)) refuse(place.at, "named and free fields together");
  const properties = record(s.properties, place.at);
  const required = s.required === undefined ? [] : list(s.required, place.at);
  const lost = required.find((name) => typeof name !== "string" || !(name in properties));
  if (lost !== undefined) refuse(place.at, `the required field ${JSON.stringify(lost)}`);
  const fields = Object.entries(properties).map(([name, schema]) => {
    const at = `${place.at}.${name}`;
    const note = record(schema, at).description;
    const shape = readShape(schema, { ...place, at });
    return {
      name,
      required: required.includes(name),
      shape,
      note: note === undefined ? "" : text(note, at),
    };
  });
  return { kind: "object", fields };
}

function readUnion(s: JsonObject, place: Place): Shape {
  only(s, CHOICE_WORDS, place.at);
  const options = flatten(s, place.at);
  const present = options.filter((option) => option.type !== "null");
  const [first] = present;
  const shape = present.length === 1 ? readShape(first, place) : readOptions(present, place);
  return present.length === options.length ? shape : { kind: "maybe", of: shape };
}

export function flatten(s: JsonObject, at: string): JsonObject[] {
  const inner = list(s.anyOf ?? s.oneOf, at).map((option) => record(option, at));
  return inner.flatMap((option) =>
    "anyOf" in option || "oneOf" in option ? flatten(option, at) : [option],
  );
}

function readOptions(options: readonly JsonObject[], place: Place): Shape {
  const values = options.flatMap((option) => (option.const === undefined ? [] : [option.const]));
  if (values.length === options.length) return readEnum(values, place);
  const shapes = options.map((option) => readShape(option, place));
  const objects = shapes.filter((shape) => shape.kind === "object");
  if (objects.length < options.length) refuse(place.at, "a union of these types");
  const tag = tagOf(options);
  const labelled = objects.map((shape, i) =>
    tag === undefined
      ? own(shape, objects, place)
      : tagged(shape, tag, record(options[i], place.at)),
  );
  return { kind: "choice", side: place.side, tag, options: labelled };
}

/** The first field that holds another fixed text in each option. */
function tagOf(options: readonly JsonObject[]): string | undefined {
  const values = (name: string) =>
    options.map((option) => constOf(option, name)).filter((value) => value !== undefined);
  const names = Object.keys(isObject(options[0]?.properties) ? options[0].properties : {});
  return names.find((name) => new Set(values(name)).size === options.length);
}

function constOf(option: JsonObject, name: string): string | undefined {
  const field = isObject(option.properties) ? option.properties[name] : undefined;
  return isObject(field) && typeof field.const === "string" ? field.const : undefined;
}

function tagged(shape: ObjectShape, tag: string, option: JsonObject): Option {
  const label = constOf(option, tag) ?? "";
  const fields = shape.fields.map((field): Field =>
    field.name === tag ? { ...field, shape: { kind: "const", value: label } } : field,
  );
  return { label, shape: { kind: "object", fields } };
}

/** Without a tag, an option is known by a required field that no other option has. */
function own(shape: ObjectShape, all: readonly ObjectShape[], place: Place): Option {
  const others = all.filter((one) => one !== shape).flatMap((one) => one.fields);
  const mine = shape.fields.find(
    (field) => field.required && !others.some((other) => other.name === field.name),
  );
  if (mine === undefined) return refuse(place.at, "a union whose options look alike");
  return { label: mine.name, shape };
}
