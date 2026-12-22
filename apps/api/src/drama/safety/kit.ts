// Shared by the safety endpoints: contract lines, the database's refusals as answers, and who is asking.
import type { Request, Response } from "express";
import { ERROR_CODES, type ErrorCode } from "@tribe/policy";
import { type Result, validate } from "@tribe/validators";
import { idempotencyHeader, isIdempotencyKey } from "../../inputs/api";
import { sendProblem } from "../../problem";
import { type Operation, isId, issueIn, refusal } from "../shared";

type Schema = Record<string, unknown>;
export const text: Schema = { type: "string" };
export const whole: Schema = { type: "integer" };
export const yes: Schema = { type: "boolean" };
export const obj = (properties: Schema, required = Object.keys(properties)): Schema => ({
  type: "object",
  required,
  additionalProperties: false,
  properties,
});
export const listOf = (item: Schema): Schema => obj({ items: { type: "array", items: item } });

interface Line {
  route: `${"get" | "post" | "put" | "delete"} ${string}`;
  id: string;
  summary: string;
  input?: { toJSONSchema: (o: { io: "input" }) => Schema };
  keyed?: true;
  status?: number;
  output: Schema;
  /** What the answer is, when it is not JSON. */
  media?: string;
  refuses: readonly ErrorCode[];
}
const METHODS = ["get", "post", "put", "delete"] as const;
const json = (schema: Schema) => ({ "application/json": { schema } });

interface Answer {
  description: string;
  content: Schema;
}
function refusals(codes: readonly ErrorCode[]): Record<string, Answer> {
  const schema = { $ref: "#/components/schemas/Problem" };
  const statuses = new Set(codes.map((code) => ERROR_CODES[code].status));
  const named = (status: number) =>
    codes.filter((code) => ERROR_CODES[code].status === status).join(" or ");
  return Object.fromEntries(
    [...statuses].map((status) => [
      String(status),
      { description: named(status), content: { "application/problem+json": { schema } } },
    ]),
  );
}
function requestBody(input: Line["input"]): Pick<Operation, "requestBody"> {
  if (input === undefined) return {};
  const schema = input.toJSONSchema({ io: "input" });
  delete schema.$schema;
  return { requestBody: { required: true, content: json(schema) } };
}
function done({ status = 200, media = "application/json", output }: Line): Record<string, Answer> {
  return { [String(status)]: { description: "Done", content: { [media]: { schema: output } } } };
}
/** One contract entry. Every path outside /public/ needs a session. */
export function operation(line: Line): Operation {
  const [verb = "", path = ""] = line.route.split(" ");
  const inPath = [...path.matchAll(/\{(\w+)\}/gu)].map(([, name]) => ({
    name,
    in: "path",
    required: true,
    schema: text,
  }));
  const open = path.startsWith("/api/v1/public/");
  const always: ErrorCode[] = open ? ["RATE_LIMITED"] : ["SESSION_EXPIRED", "RATE_LIMITED"];
  return {
    method: METHODS.find((name) => name === verb) ?? "get",
    path,
    operationId: line.id,
    summary: line.summary,
    parameters: line.keyed === true ? [...inPath, idempotencyHeader] : inPath,
    ...(open ? {} : { security: [{ session: [] }] }),
    ...requestBody(line.input),
    responses: { ...done(line), ...refusals([...line.refuses, ...always]) },
  };
}

/** A send that anybody may make, signed in or not: kept once, answered with a ticket. */
export const sending = (line: Pick<Line, "route" | "id" | "summary" | "input">): Operation =>
  operation({
    ...line,
    keyed: true,
    status: 201,
    output: obj({ receipt: text, code: { type: ["string", "null"] }, dueAt: text }),
    refuses: [
      "VALIDATION_FAILED",
      "IDEMPOTENCY_KEY_REQUIRED",
      "NOT_FOUND",
      "IDEMPOTENCY_CONFLICT",
      "INTAKE_UNAVAILABLE",
    ],
  });

/** Runs one endpoint; a refusal the database raised becomes its problem answer, anything else goes to the filter. */
export async function answering(res: Response, work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    const code = refusal(error);
    if (code === undefined) throw error;
    sendProblem(res, code, issueIn(error));
  }
}

/** Whether the id in the path can be one at all; if not, the refusal has been sent. */
export function idParam(id: string, res: Response): boolean {
  if (isId(id)) return true;
  sendProblem(res, "NOT_FOUND");
  return false;
}
/** The checked body, or null after the refusal has been sent. */
export function bodyOf<T>(
  schema: Parameters<typeof validate<T>>[0],
  req: Request,
  res: Response,
): T | null {
  const input: Result<T> = validate(schema, req.body);
  if (input.ok) return input.value;
  sendProblem(res, "VALIDATION_FAILED", { issues: input.issues });
  return null;
}
/** The id of the path and the checked body, or null after the refusal has been sent. */
export function idAndBody<T>(
  schema: Parameters<typeof validate<T>>[0],
  req: Request,
  res: Response,
): { id: string; input: T } | null {
  const id = String(req.params.id);
  const input = idParam(id, res) ? bodyOf(schema, req, res) : null;
  return input === null ? null : { id, input };
}
/** The Idempotency-Key header, or null after the refusal has been sent. */
export function keyOf(req: Request, res: Response): string | null {
  const key = req.headers["idempotency-key"];
  if (isIdempotencyKey(key)) return key;
  sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
  return null;
}
