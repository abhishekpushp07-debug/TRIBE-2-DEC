// Writes one Kotlin function for each operation of the contract. What the contract asks for is a parameter without a
// default, so a call that forgets If-Match or the retry key does not compile.
import { formOf, HEAD, identifier, note, quoted, typeOf } from "./kotlin-types.ts";
import type { Body, Input, Operation } from "./model.ts";
import type { Names } from "./names.ts";
import { refuse, type Shape } from "./schema.ts";

const SIGNED = { never: "NEVER", maybe: "IF_POSSIBLE", always: "ALWAYS" } as const;
const RETRY_KEY = "Idempotency-Key";

interface Parameter {
  readonly name: string;
  readonly type: string;
  readonly required: boolean;
}

export function writeApi(operations: readonly Operation[], names: Names): string {
  return `${HEAD}
/** Every call of the contract. */
class Api(private val calls: Calls) {
${operations.map((operation) => writeCall(operation, names)).join("\n")}}
`;
}

function writeCall(operation: Operation, names: Names): string {
  const parameters = parametersOf(operation, names);
  if (new Set(parameters.map(({ name }) => name)).size < parameters.length)
    refuse(operation.id, "two parameters that look alike as Kotlin names");
  // What must be given stands first, in the order of the address, the headers, the body and the query.
  const ordered = [
    ...parameters.filter((one) => one.required),
    ...parameters.filter((one) => !one.required),
  ];
  const signature = ordered.map(({ name, type, required }) =>
    required ? `        ${name}: ${type},\n` : `        ${name}: ${type}? = null,\n`,
  );
  const [type, reader] = answerOf(operation, names);
  return `${note(operation.note, "    ")}    suspend fun ${identifier(operation.id)}(${signature.length === 0 ? "" : `\n${signature.join("")}    `}): Answer<${type}> = calls.ask(
        Ask(
${asked(operation, names)
  .map((line) => `            ${line},\n`)
  .join("")}        ),
        ${reader},
    )
`;
}

function parametersOf({ inputs, body }: Operation, names: Names): Parameter[] {
  const at = (place: Input["place"]) =>
    inputs.filter((input) => input.place === place).map((input) => parameterOf(input, names));
  const sent =
    body === undefined
      ? []
      : [{ name: "body", type: bodyType(body.shape, names), required: body.required }];
  return [...at("path"), ...at("header"), ...sent, ...at("query")];
}

const bodyType = (shape: Shape, names: Names) =>
  shape.kind === "binary" ? "ByteArray" : typeOf(shape, names);

function parameterOf(input: Input, names: Names): Parameter {
  const { required, shape } = input;
  if (input.name === RETRY_KEY) return { name: "retryKey", type: "RetryKey", required };
  return { name: identifier(input.name), type: typeOf(shape, names), required };
}

/** The value of a parameter as text; a missing one stays null and is not sent. */
function valueOf(input: Input): string {
  const name = input.name === RETRY_KEY ? "retryKey" : identifier(input.name);
  if (input.shape.kind === "text" && input.name !== RETRY_KEY) return name;
  const step = input.required ? "." : "?.";
  const plain = ["integer", "number", "boolean"].includes(input.shape.kind);
  return `${name}${step}${plain ? "toString()" : "text"}`;
}

function asked(operation: Operation, names: Names): string[] {
  const { inputs, body, method, path, session } = operation;
  const holes = new Map(inputs.map((input) => [input.name, valueOf(input)]));
  const address = quoted(path).replaceAll(
    /\{([^}]+)\}/gu,
    (_, name: string) => `\${part(${holes.get(name) ?? name})}`,
  );
  const pairs = (place: Input["place"]) =>
    inputs
      .filter((input) => input.place === place)
      .map((input) => `${quoted(input.name)} to ${valueOf(input)}`);
  const lines = [quoted(method), address, `Signed.${SIGNED[session]}`];
  if (pairs("query").length > 0) lines.push(`query = listOf(${pairs("query").join(", ")})`);
  if (pairs("header").length > 0) lines.push(`headers = listOf(${pairs("header").join(", ")})`);
  if (body !== undefined) lines.push(bodyLine(body, names));
  if (operation.answer?.kind === "binary") lines.push(`accept = "*/*"`);
  return lines;
}

/** A file goes as its own bytes, everything else in its form. */
function bodyLine({ shape, required }: Body, names: Names): string {
  if (shape.kind === "binary") return "file = body";
  const form = formOf(shape, names);
  return `body = ${required ? `${form}.write(body)` : `body?.let(${form}::write)`}`;
}

function answerOf({ answer }: Operation, names: Names): [type: string, reader: string] {
  if (answer === undefined) return ["Unit", "nothing"];
  if (answer.kind === "binary") return ["ByteArray", "bytes"];
  return [typeOf(answer, names), `json(${formOf(answer, names)})`];
}
