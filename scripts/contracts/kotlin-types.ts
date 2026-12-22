// Writes the Kotlin types of the contract, each with its form in JSON.
import { camel, type Declared, type Names, optionName } from "./names.ts";
import {
  type ChoiceShape,
  type Constant,
  type EnumShape,
  type Field,
  type ObjectShape,
  refuse,
  type Shape,
} from "./schema.ts";

export const HEAD = `// Generated from openapi.json by npm run contract:gen.
package dev.tribe.contracts
`;
const HARD = new Set(
  "as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while".split(
    " ",
  ),
);
const PLAIN = {
  text: ["String", "TextForm"],
  moment: ["Moment", "MomentForm"],
  day: ["Day", "DayForm"],
  integer: ["Long", "WholeForm"],
  number: ["Double", "NumberForm"],
  boolean: ["Boolean", "FlagForm"],
  json: ["Json.Fields", "FreeForm"],
} as const;
const AROUND = { list: "List", map: "Map", maybe: "Maybe" } as const;

export function identifier(name: string): string {
  const word = camel(name);
  return HARD.has(word) ? `\`${word}\`` : word;
}

export function note(line: string, indent = ""): string {
  if (line === "") return "";
  return `${indent}/** ${line.replaceAll("*/", "* /").replaceAll(/\s+/gu, " ").trim()} */\n`;
}

export function typeOf(shape: Shape, names: Names): string {
  switch (shape.kind) {
    case "list":
      return `List<${typeOf(shape.of, names)}>`;
    case "map":
      return `Map<String, ${typeOf(shape.of, names)}>`;
    case "maybe":
      return `${typeOf(shape.of, names)}?`;
    case "enum":
    case "object":
    case "choice":
      return names.of(shape);
    case "const":
    case "binary":
      return refuse(shape.kind, "a value that has no type of its own");
    case "text":
    case "moment":
    case "day":
    case "integer":
    case "number":
    case "boolean":
    case "json":
      return PLAIN[shape.kind][0];
  }
}

export function formOf(shape: Shape, names: Names): string {
  switch (shape.kind) {
    case "list":
    case "map":
    case "maybe":
      return `${AROUND[shape.kind]}Form(${formOf(shape.of, names)})`;
    case "enum":
    case "object":
    case "choice":
      return `${names.of(shape)}Form`;
    case "const":
    case "binary":
      return refuse(shape.kind, "a value that has no form of its own");
    case "text":
    case "moment":
    case "day":
    case "integer":
    case "number":
    case "boolean":
    case "json":
      return PLAIN[shape.kind][1];
  }
}

export function writeTypes(names: Names): string {
  const aliases = names.aliases.map(([name, same]) => `typealias ${name} = ${same}\n`);
  return [HEAD, ...names.declared.map((one) => writeType(one, names)), aliases.join("")].join("\n");
}

function writeType({ name, shape }: Declared, names: Names): string {
  if (shape.kind === "enum") return writeWords(name, shape);
  if (shape.kind === "choice") return writeChoice(name, shape, names);
  return writeObject({ name, shape, parent: "" }, names);
}

/** A text inside Kotlin source; there a dollar sign begins a template. */
export const quoted = (value: string): string => JSON.stringify(value).replaceAll("$", "\\$");

function constant(value: string | number, name: string): string {
  const parts = String(value).replaceAll(/([a-z\d])([A-Z])/gu, "$1_$2");
  const word = parts.replaceAll(/[^A-Za-z\d]+/gu, "_").toUpperCase();
  if (!/[A-Z\d]/u.test(word)) refuse(name, `the value ${JSON.stringify(value)}`);
  return /^\d/u.test(word) ? `N${word}` : word;
}

const NEWER = "/** Came after this app: say that the app has to be updated to see it. */";

function writeWords(name: string, { side, values }: EnumShape): string {
  const open = side === "answer";
  const words = values.map((value) => [constant(value, name), String(value)] as const);
  if (new Set(words.map(([word]) => word)).size < words.length)
    refuse(name, "two values that look alike as Kotlin names");
  const known = words.filter(([word]) => !open || word !== "UNKNOWN");
  const lines = known.map(([word, value]) => `    ${word}(${quoted(value)}),\n`);
  if (open) lines.push(`\n    ${NEWER}\n    UNKNOWN("unknown"),\n`);
  const form = values.every((value) => typeof value === "number") ? "CountForm" : "WordForm";
  return `enum class ${name}(override val text: String) : Word {
${lines.join("")}}

internal object ${name}Form : Form<${name}> by ${form}(${name}.entries${open ? `, ${name}.UNKNOWN` : ""})
`;
}

function writeChoice(name: string, shape: ChoiceShape, names: Names): string {
  const options = shape.options.map((option) => ({ ...option, type: optionName(name, option) }));
  const classes = options.map((option) =>
    writeObject({ name: option.type, shape: option.shape, parent: ` : ${name}` }, names),
  );
  const reads = options.map(({ label, type }) => {
    const test = quoted(label) + (shape.tag === undefined ? " in from" : "");
    return `            ${test} -> ${type}Form.read(json)\n`;
  });
  const writes = options.map(({ type }) => `        is ${type} -> ${type}Form.write(value)\n`);
  const newer = `${name}Unknown`;
  const open = shape.side === "answer";
  if (open) {
    classes.push(`${NEWER}\ndata object ${newer} : ${name}\n`);
    writes.push(`        ${newer} -> fieldsOf()\n`);
  }
  const subject = shape.tag === undefined ? "" : `(from.may(${quoted(shape.tag)}, TextForm)) `;
  return `sealed interface ${name}

${classes.join("\n")}
internal object ${name}Form : Form<${name}> {
    override fun read(json: Json): ${name} {
        val from = json.fields()
        return when ${subject}{
${reads.join("")}            else -> ${open ? newer : `throw Unreadable("no option of the list")`}
        }
    }

    override fun write(value: ${name}): Json = when (value) {
${writes.join("")}    }
}
`;
}

interface Class {
  readonly name: string;
  readonly shape: ObjectShape;
  readonly parent: string;
}

/** A log line that prints an object must not give these away. */
const SECRET = /pin$|token|phone|device|code$|ticket|contact|email|number$/iu;

/** A fixed field is no property: the class says it by being there. */
function writeObject({ name, shape, parent }: Class, names: Names): string {
  const free = shape.fields.filter((field) => field.shape.kind !== "const");
  if (new Set(free.map((field) => camel(field.name))).size < free.length)
    refuse(name, "two fields that look alike as Kotlin names");
  const writes = shape.fields.map(
    (field) => `        ${quoted(field.name)} to ${write(field, names)},\n`,
  );
  const silent = free.some((field) => SECRET.test(field.name));
  const hidden = silent ? ` {\n    override fun toString(): String = "${name}"\n}` : "";
  const [head, body] =
    free.length === 0 ? [`data object ${name}`, ` = ${name}`] : fullClass(name, free, names);
  return `${head}${parent}${hidden}

internal object ${name}Form : Form<${name}> {
    override fun read(json: Json): ${name}${body}

    override fun write(value: ${name}): Json = fieldsOf(
${writes.join("")}    )
}
`;
}

function fullClass(name: string, fields: readonly Field[], names: Names): [string, string] {
  const values = fields.map(
    (field) => `${note(field.note, "    ")}    val ${property(field, names)},\n`,
  );
  const reads = fields.map(
    (field) => `            ${identifier(field.name)} = ${read(field, names)},\n`,
  );
  return [
    `data class ${name}(\n${values.join("")})`,
    ` {
        val from = json.fields()
        return ${name}(
${reads.join("")}        )
    }`,
  ];
}

/** Left out and sent empty are two things only where a field may be both. */
const twoWays = (field: Field) => !field.required && field.shape.kind === "maybe";

function property(field: Field, names: Names): string {
  const name = identifier(field.name);
  const type = typeOf(field.shape, names);
  if (field.required) return `${name}: ${type}`;
  return `${name}: ${twoWays(field) ? `Given<${type}>` : type}? = null`;
}

function read(field: Field, names: Names): string {
  const optional = twoWays(field) ? "given" : "may";
  const way = field.required ? "must" : optional;
  return `from.${way}(${quoted(field.name)}, ${formOf(field.shape, names)})`;
}

function write(field: Field, names: Names): string {
  const { shape, required } = field;
  if (shape.kind === "const") return writeConst(shape.value);
  const form = formOf(shape, names);
  const value = `value.${identifier(field.name)}`;
  if (required) return `${form}.write(${value})`;
  return `${value}?.let { ${form}.write(it${twoWays(field) ? ".value" : ""}) }`;
}

function writeConst(value: Constant): string {
  if (typeof value === "string") return `Json.Text(${quoted(value)})`;
  return typeof value === "boolean" ? `Json.Flag(${String(value)})` : `Json.Number("${value}")`;
}
