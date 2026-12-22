// The rules by which one schema breaks the promise of an older one. `side` turns them round: an app reads an answer,
// so the server may not send less there; it writes a request, so the server may not ask for more.
import {
  flatten,
  isObject,
  type Json,
  type JsonObject,
  list,
  type Place,
  record,
} from "./schema.ts";

type Rule = (before: JsonObject, now: JsonObject, place: Place) => string[];

// A lower limit of these, or a higher one of those, refuses what an old app sends.
const HIGHEST = ["maximum", "maxLength", "maxItems"];
const LOWEST = ["minimum", "minLength", "minItems"];
const RULES: readonly Rule[] = [emptiness, values, fields, items, limits, defaults, meaning];

export function broken(before: JsonObject, now: JsonObject, place: Place): string[] {
  const [old, next] = [before, now].map((schema) => optionsOf(schema, place.at));
  if (old === undefined || next === undefined) return [];
  if (old.length === 1 && next.length === 1) return plain(before, now, place);
  const known = new Map(next.map((option) => [labelOf(option), option]));
  const lines = old.flatMap((option) => {
    const label = labelOf(option);
    const same = known.get(label);
    const at = `${place.at} (${label})`;
    return same === undefined ? [`${at}: is gone`] : plain(option, same, { ...place, at });
  });
  return [...emptiness(before, now, place), ...meaning(before, now, place), ...lines];
}

function plain(before: JsonObject, now: JsonObject, place: Place): string[] {
  const [old, next] = [before, now].map((schema) => single(schema, place.at));
  if (old === undefined || next === undefined) return [];
  if (typeOf(old) !== typeOf(next)) return [`${place.at}: ${typeOf(old)} became ${typeOf(next)}`];
  return RULES.flatMap((rule) => rule(old, next, place));
}

/** The options of a union without the empty one; anything else, and a list of fixed values, is one option. */
function optionsOf(schema: JsonObject, at: string): JsonObject[] {
  if (!("anyOf" in schema || "oneOf" in schema)) return [schema];
  const options = flatten(schema, at).filter((option) => option.type !== "null");
  return options.every((option) => "const" in option) ? [schema] : options;
}

/** A union of one option and null, or of fixed values, as the plain schema it stands for. */
function single(schema: JsonObject, at: string): JsonObject {
  if (!("anyOf" in schema || "oneOf" in schema)) return schema;
  const all = flatten(schema, at);
  const [first = {}, ...more] = all.filter((option) => option.type !== "null");
  const type = [first.type ?? "string", ...(all.length > more.length + 1 ? ["null"] : [])];
  const fixed =
    more.length > 0 ? { enum: [first, ...more].map((option) => option.const ?? null) } : {};
  return { ...first, const: undefined, ...fixed, ...withoutUnion(schema), type };
}

function withoutUnion(schema: JsonObject): JsonObject {
  return Object.fromEntries(
    Object.entries(schema).filter(([key]) => !/^(?:any|one)Of$/u.test(key)),
  );
}

/** A value inside a line for a person. */
const said = (value: Json | undefined): string =>
  typeof value === "string" ? value : JSON.stringify(value ?? null);

/** What tells an option of a union from the others: its fixed fields, else the fields it needs. */
function labelOf(option: JsonObject): string {
  const properties = isObject(option.properties) ? Object.entries(option.properties) : [];
  const fixed = properties.flatMap(([name, field]) =>
    isObject(field) && field.const !== undefined ? [`${name} ${said(field.const)}`] : [],
  );
  return fixed.length > 0 ? fixed.join(", ") : said(option.required ?? option.type);
}

const typesOf = (schema: JsonObject): readonly Json[] => [schema.type ?? []].flat();

const mayBeEmpty = (schema: JsonObject) => typesOf(schema).includes("null");

/** The type as one word; a format makes another type of a text, and free names make a map of an object. */
function typeOf(schema: JsonObject): string {
  const named = typesOf(schema).filter((type) => type !== "null");
  const type = named.length === 0 ? "string" : named.map(said).join(" or ");
  if (type === "object" && isObject(schema.additionalProperties)) return "map";
  return schema.format === undefined ? type : `${type} ${said(schema.format)}`;
}

function emptiness(before: JsonObject, now: JsonObject, { at, side }: Place): string[] {
  const [was, is] = [before, now].map((schema) => mayBeEmpty(single(schema, at)));
  if (was === is) return [];
  if (side === "answer" && is === true) return [`${at}: may be empty now`];
  return side === "request" && was === true ? [`${at}: may not be empty any more`] : [];
}

function valuesOf(schema: JsonObject): readonly Json[] | undefined {
  if (schema.const !== undefined) return [schema.const];
  return Array.isArray(schema.enum) ? schema.enum.filter((value) => value !== null) : undefined;
}

function values(before: JsonObject, now: JsonObject, { at, side }: Place): string[] {
  const [was, is] = [before, now].map(valuesOf);
  if (was === undefined)
    return is === undefined || side === "answer" ? [] : [`${at}: takes only a list of values now`];
  if (is === undefined) return side === "answer" ? [`${at}: its list of values is gone`] : [];
  const lost = was.filter((value) => !is.includes(value));
  return lost.length === 0 ? [] : [`${at}: no longer knows ${lost.map(said).join(", ")}`];
}

function fields(before: JsonObject, now: JsonObject, place: Place): string[] {
  const [was, is] = [propertiesOf(before, place), propertiesOf(now, place)];
  const [needed, needs] = [neededOf(before, place), neededOf(now, place)];
  const prefix = place.at === "" ? "" : `${place.at}.`;
  const lines = Object.entries(was).flatMap(([name, schema]) => {
    const at = prefix + name;
    if (is[name] === undefined) return [`${at}: is gone`];
    const missing = place.side === "answer" && needed.includes(name) && !needs.includes(name);
    const inner = broken(record(schema, at), record(is[name], at), { ...place, at });
    return missing ? [`${at}: may be left out now`, ...inner] : inner;
  });
  const added = place.side === "answer" ? [] : needs.filter((name) => !needed.includes(name));
  return [...lines, ...added.map((name) => `${prefix}${said(name)}: is needed now`)];
}

const propertiesOf = (schema: JsonObject, { at }: Place) => record(schema.properties ?? {}, at);
const neededOf = (schema: JsonObject, { at }: Place) => list(schema.required ?? [], at);

function items(before: JsonObject, now: JsonObject, place: Place): string[] {
  const inner = (from: Json | undefined, to: Json | undefined, step: string) =>
    isObject(from) && isObject(to) ? broken(from, to, { ...place, at: place.at + step }) : [];
  return [
    ...inner(before.items, now.items, "[]"),
    ...inner(before.additionalProperties, now.additionalProperties, ".*"),
  ];
}

function limits(before: JsonObject, now: JsonObject, { at, side }: Place): string[] {
  if (side === "answer") return [];
  const limit = (schema: JsonObject, name: string, none: number) =>
    typeof schema[name] === "number" ? schema[name] : none;
  const lower = HIGHEST.filter(
    (name) => limit(now, name, Infinity) < limit(before, name, Infinity),
  );
  const higher = LOWEST.filter(
    (name) => limit(now, name, -Infinity) > limit(before, name, -Infinity),
  );
  const lines = [...lower, ...higher].map((name) => `${at}: ${name} is ${said(now[name])} now`);
  if (now.pattern !== undefined && now.pattern !== before.pattern)
    lines.push(`${at}: another pattern`);
  return lines;
}

function defaults(before: JsonObject, now: JsonObject, { at }: Place): string[] {
  return before.default === now.default ? [] : [`${at}: left out, it means something else now`];
}

function meaning(before: JsonObject, now: JsonObject, { at }: Place): string[] {
  return before.description === now.description ? [] : [`${at}: another meaning`];
}
