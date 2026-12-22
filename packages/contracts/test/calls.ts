// Plays cases against both clients: a call, what it sends, the replies that a test gives, and what the app is told.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { formOf, identifier, typeOf } from "../../../scripts/contracts/kotlin-types.ts";
import { type Input, type Operation, readContract } from "../../../scripts/contracts/model.ts";
import { camel, nameTypes, type Names } from "../../../scripts/contracts/names.ts";
import type { Json, Shape } from "../../../scripts/contracts/schema.ts";
import { run } from "./kotlin.ts";
import { sample, turns } from "./samples.ts";

/** `cut`: no answer. "unreachable" says that the call surely never left the phone. */
export type Reply =
  { cut: "later" | "unreachable" } | { status: number; body: string; retryAfter?: string };
export interface Case {
  call: string;
  body?: Json;
  replies: Reply[];
  /** The session needs the network for its first token, and there is none. */
  noToken?: boolean;
  chance?: number;
}
export interface Sent {
  method: string;
  path: string;
  headers: Record<string, string>;
  body?: Json;
}
export interface Outcome {
  answer: {
    value?: unknown;
    problem?: unknown;
    code?: string;
    reason?: string;
    issues?: string[];
    extra?: Record<string, unknown>;
    retryAfter?: number;
    repeated?: boolean;
    print?: string;
    mayBeDone?: boolean;
  };
  sent: Sent[];
  waits: number[];
}

export const reply = (status: number, body: unknown, retryAfter?: string): Reply => ({
  status,
  body: Buffer.from(typeof body === "string" ? body : JSON.stringify(body)).toString("base64"),
  ...(retryAfter === undefined ? {} : { retryAfter }),
});

/** The words of an address that a sample call uses, as they travel. */
export const WORD = "a b/ç";
export const KEY = "retry-key-1";

/** Plays the cases with the compiled Kotlin client; the folder takes the files between the two programs. */
export async function playKotlin(
  classes: string[],
  folder: string,
  cases: Case[],
): Promise<Outcome[]> {
  const files = ["cases", "results"].map((name) =>
    join(folder, `${name}-${process.hrtime.bigint()}.jsonl`),
  );
  const [from = "", to = ""] = files;
  const lines = cases.map((one) => {
    const replies = one.replies.map((r) => ("cut" in r ? r : { ...r, status: r.status }));
    return JSON.stringify({ ...one, replies });
  });
  await writeFile(from, lines.join("\n"));
  await run(classes, files);
  const results = (await readFile(to, "utf8")).trimEnd().split("\n");
  return results.map((line): Outcome => JSON.parse(line));
}

/** Whether a call of this case sends everything, or only what must be given. */
const isFull = (one: Case) => !one.call.endsWith(" bare");

/** What a call of this operation gives beside its body. */
const givenOf = ({ inputs }: Operation, full: boolean) =>
  inputs.filter((input) => full || input.required);

const sends = ({ body }: Operation, full: boolean) => body !== undefined && (full || body.required);

/** The body of a case; nothing where its call takes none. */
const bodyOf = (operation: Operation, one: Case): Pick<Case, "body"> =>
  sends(operation, isFull(one)) && one.body !== undefined ? { body: one.body } : {};

/** A Kotlin file with two calls of each operation: with everything, and only with what must be given. */
export function everyCall(document: unknown): string {
  const operations = readContract(document);
  const names = nameTypes(operations);
  const lines = operations.flatMap((operation) =>
    [true, false].map((full) => {
      const { id, body } = operation;
      const given = givenOf(operation, full);
      const values = given.map((input) => `${kotlinName(input)} = ${kotlinValue(input, names)}`);
      const sent = body !== undefined && sends(operation, full);
      if (sent) values.push(`body = ${formIn(body.shape, names)}.read(body)`);
      const form = answerForm(operation, names);
      const call = `api.${identifier(id)}(${values.join(", ")}).seen(${form})`;
      return `    call("${id}${full ? "" : " bare"}") { api, ${sent ? "body" : "_"} -> ${call} },\n`;
    }),
  );
  return `package dev.tribe.contracts

private fun call(id: String, run: suspend (Api, Json) -> Json) = id to run

internal val EVERY = mapOf(
${lines.join("")})
`;
}

const kotlinName = ({ name }: Input) =>
  name === "Idempotency-Key" ? "retryKey" : identifier(name);

function kotlinValue({ name, shape }: Input, names: Names): string {
  if (name === "Idempotency-Key") return `RetryKey("${KEY}")`;
  if (shape.kind === "enum") return `${typeOf(shape, names)}.entries.first()`;
  if (shape.kind === "boolean") return "true";
  return shape.kind === "integer" ? "7" : `"${WORD}"`;
}

const formIn = (shape: Shape, names: Names) =>
  shape.kind === "binary" ? "SizeForm" : formOf(shape, names);

const answerForm = ({ answer }: Operation, names: Names) =>
  answer === undefined ? "NothingForm" : formIn(answer, names);

/** What the web client takes for the same call. */
export function webInput(operation: Operation, one: Case): Record<string, Json | undefined> {
  const values = givenOf(operation, isFull(one)).map((input) => {
    const plain = input.place === "header" ? camel(input.name) : input.name;
    return [input.name === "Idempotency-Key" ? "retryKey" : plain, inputValue(input)];
  });
  const sent = bodyOf(operation, one);
  return { ...Object.fromEntries(values), ...sent };
}

function inputValue({ name, shape }: Input): string | number | boolean {
  if (name === "Idempotency-Key") return KEY;
  if (shape.kind === "enum") return shape.values[0] ?? "";
  if (shape.kind === "boolean") return true;
  return shape.kind === "integer" ? 7 : WORD;
}

const bodyType = ({ body }: Operation) =>
  body?.shape.kind === "binary" ? "application/octet-stream" : "application/json";

/** The method, the address, the headers and the body that the contract asks for in this call. */
export function expected(operation: Operation, one: Case): Sent {
  const given = givenOf(operation, isFull(one)).map((input) => ({
    ...input,
    value: String(inputValue(input)),
  }));
  const named = (place: Input["place"]) => given.filter((input) => input.place === place);
  let { path } = operation;
  for (const { name, value } of named("path"))
    path = path.replace(`{${name}}`, encodeURIComponent(value));
  const query = named("query").map(({ name, value }) => `${name}=${encodeURIComponent(value)}`);
  const body = bodyOf(operation, one);
  return {
    method: operation.method,
    path: query.length === 0 ? path : `${path}?${query.join("&")}`,
    headers: {
      accept: operation.answer?.kind === "binary" ? "*/*" : "application/json",
      ...(operation.session === "never" ? {} : { authorization: "Bearer token-1" }),
      ...("body" in body ? { "content-type": bodyType(operation) } : {}),
      ...Object.fromEntries(named("header").map(({ name, value }) => [name.toLowerCase(), value])),
    },
    ...body,
  };
}

/** A case for every turn of an operation: what it sends, and an answer that the contract allows. */
export function everyAnswer(operation: Operation): (Case & { answer: Json })[] {
  const { id, body, answer } = operation;
  const shapes = [body?.shape, answer].filter((shape) => shape !== undefined);
  return Array.from({ length: turns(shapes) }, (_, turn) => {
    const said = answer === undefined ? null : sample(answer, turn);
    return {
      call: turn % 2 === 0 ? id : `${id} bare`,
      ...(body === undefined ? {} : { body: sample(body.shape, turn) }),
      replies: [reply(200, said ?? "")],
      // The test program tells of a file only its size.
      answer: answer?.kind === "binary" ? 2 : said,
    };
  });
}
