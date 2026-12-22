// The names of the types that both clients share. Every place in the contract has its own name, made of the operation
// and the field, so a name stays when other lanes add routes. Equal types are one type under all their names.
import type { Input, Operation } from "./model.ts";
import {
  type ChoiceShape,
  type EnumShape,
  type ObjectShape,
  refuse,
  type Shape,
} from "./schema.ts";

export type Named = ChoiceShape | EnumShape | ObjectShape;
export interface Declared {
  readonly name: string;
  readonly shape: Named;
}
/** `aliases`: another name for a type, and the name it is declared under. */
export interface Names {
  readonly declared: readonly Declared[];
  readonly aliases: readonly (readonly [name: string, declared: string])[];
  readonly of: (shape: Named) => string;
}

const capital = (word: string) => word.slice(0, 1).toUpperCase() + word.slice(1);

/** `created_at`, `dueAt` and `X-Viewer-Ticket` as words: the X of a header says nothing. */
function words(name: string): string[] {
  const parts = name.replace(/^X-/u, "").replaceAll(/([a-z\d])([A-Z])/gu, "$1 $2");
  return parts.split(/[^A-Za-z\d]+/u).filter((part) => part !== "");
}

export const pascal = (name: string): string => words(name).map(capital).join("");

export function camel(name: string): string {
  const [first = "", ...rest] = words(name);
  return first.toLowerCase() + rest.map((word) => capital(word.toLowerCase())).join("");
}

/** The address of a call as code of a client: `written` says how that client writes the parameter of a hole. */
export function addressOf(
  path: string,
  inputs: readonly Input[],
  written: (input: Input) => string,
): string {
  const holes = new Map(inputs.map((input) => [input.name, written(input)]));
  return path.replaceAll(
    /\{([^}]+)\}/gu,
    (_, name: string) => `\${part(${holes.get(name) ?? name})}`,
  );
}

/** One of `dramas` is a drama, and one of `shelves` is a shelf. */
function singular(name: string): string {
  if (name.endsWith("ies")) return `${name.slice(0, -3)}y`;
  if (name.endsWith("ves")) return `${name.slice(0, -3)}f`;
  return name.endsWith("s") && !name.endsWith("ss") ? name.slice(0, -1) : name;
}

const isList = (shape: Shape): boolean =>
  shape.kind === "list" || (shape.kind === "maybe" && isList(shape.of));

/** The same type, whatever the notes beside its fields say. */
const keyOf = (shape: Shape): string =>
  JSON.stringify(shape, (key, value: unknown) => (key === "note" ? undefined : value));

class Collector {
  readonly declared: Declared[] = [];
  readonly aliases: [string, string][] = [];
  private readonly names = new Map<string, string>();
  private readonly taken = new Map<string, string>();

  of(shape: Named): string {
    return this.names.get(keyOf(shape)) ?? refuse(keyOf(shape), "a type without a name");
  }

  /** `inner` begins the names of the types inside. */
  take(shape: Shape, name: string, inner = name): void {
    switch (shape.kind) {
      case "list":
      case "map":
      case "maybe":
        this.take(shape.of, name, inner);
        break;
      case "enum":
        this.add(shape, name);
        break;
      case "object":
        this.add(shape, name);
        this.takeFields(shape, inner);
        break;
      case "choice":
        this.takeChoice(shape, name);
        break;
      case "text":
      case "moment":
      case "day":
      case "integer":
      case "number":
      case "boolean":
      case "json":
      case "binary":
      case "const":
        break;
    }
  }

  private takeChoice(shape: ChoiceShape, name: string): void {
    if (!this.add(shape, name)) return;
    for (const option of shape.options) this.takeFields(option.shape, optionName(name, option));
  }

  private takeFields(shape: ObjectShape, inner: string): void {
    for (const field of shape.fields) {
      const name = inner + pascal(isList(field.shape) ? singular(field.name) : field.name);
      // The answer itself has this name, so a field called "answer" in it needs another.
      this.take(field.shape, name === `${inner}Answer` ? `${name}Value` : name);
    }
  }

  /** False when an equal type is declared already. */
  private add(shape: Named, name: string): boolean {
    const key = keyOf(shape);
    const holder = this.taken.get(name);
    if (holder === key) return false;
    if (holder !== undefined) refuse(name, "two different types with this name");
    this.taken.set(name, key);
    const same = this.names.get(key);
    if (same !== undefined) {
      this.aliases.push([name, same]);
      return false;
    }
    this.names.set(key, name);
    this.declared.push({ name, shape });
    return true;
  }
}

export const optionName = (choice: string, option: { readonly label: string }): string =>
  choice + pascal(option.label);

export function nameTypes(operations: readonly Operation[]): Names {
  const found = new Collector();
  for (const { id, inputs, body, answer } of operations) {
    const name = capital(id);
    for (const input of inputs) found.take(input.shape, name + pascal(input.name));
    if (body !== undefined) found.take(body.shape, `${name}Body`);
    if (answer !== undefined) found.take(answer, `${name}Answer`, name);
  }
  return { declared: found.declared, aliases: found.aliases, of: (shape) => found.of(shape) };
}
