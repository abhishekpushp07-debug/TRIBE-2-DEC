// The contract of the five upload doors.
import { UploadPartsInput, UploadStartInput } from "@tribe/validators";
import { idempotencyHeader } from "../../inputs/api";
import type { Operation } from "../shared";

const str = { type: "string" };
const int = { type: "integer" };
const list = (items: object) => ({ type: "array", items });
const obj = (properties: Record<string, object>, optional: string[] = []) => ({
  type: "object",
  required: Object.keys(properties).filter((name) => !optional.includes(name)),
  additionalProperties: false,
  properties,
});
const json = (schema: object) => ({ content: { "application/json": { schema } } });
function body(input: typeof UploadStartInput | typeof UploadPartsInput) {
  const schema = input.toJSONSchema({ io: "input" });
  delete schema.$schema; // the surrounding document names the dialect
  return { required: true, ...json(schema) };
}
const Problem = { $ref: "#/components/schemas/Problem" };
const problems = (byStatus: Record<string, string>) =>
  Object.fromEntries(
    Object.entries({ ...byStatus, "401": "SESSION_EXPIRED", "404": "NOT_FOUND" }).map(
      ([status, description]) => [
        status,
        { description, content: { "application/problem+json": { schema: Problem } } },
      ],
    ),
  );

const Upload = obj(
  {
    id: str,
    drama_id: str,
    episode_id: str,
    kind: { type: "string", enum: ["episode", "trailer", "cover"] },
    type: str,
    state: str,
    reason: str,
    bytes: int,
    part_bytes: int,
    parts_total: int,
    present: list(int),
    job: obj({ step: str, percent: int }),
    expires_at: str,
  },
  ["episode_id", "reason", "present", "job"],
);
const Part = obj({
  number: int,
  url: str,
  headers: { type: "object", additionalProperties: str },
});
const id = { name: "id", in: "path", required: true, schema: str };
const security = [{ session: [] }];

export const OPERATIONS: readonly Operation[] = [
  {
    method: "post",
    path: "/api/v1/dramas/{id}/uploads",
    operationId: "startUpload",
    summary: "Start the upload of an episode, a trailer or a cover of my drama",
    parameters: [id, idempotencyHeader],
    security,
    requestBody: body(UploadStartInput),
    responses: {
      "201": { description: "The upload and how to cut the file", ...json(Upload) },
      ...problems({
        "400": "VALIDATION_FAILED or IDEMPOTENCY_KEY_REQUIRED",
        "403": "REMOVED_BY_PLATFORM or FORBIDDEN",
        "409": "IDEMPOTENCY_CONFLICT",
        "429": "UPLOAD_LIMIT or RATE_LIMITED",
        "503": "STORE_UNAVAILABLE",
      }),
    },
  },
  {
    method: "get",
    path: "/api/v1/uploads/{id}",
    operationId: "getUpload",
    summary: "One of my uploads: the parts that arrived, then the progress of its video",
    parameters: [id],
    security,
    responses: {
      "200": { description: "The upload", ...json(Upload) },
      ...problems({ "409": "UPLOAD_CLOSED", "429": "RATE_LIMITED", "503": "STORE_UNAVAILABLE" }),
    },
  },
  {
    method: "post",
    path: "/api/v1/uploads/{id}/parts",
    operationId: "signUploadParts",
    summary: "Addresses for up to 100 parts, 15 minutes each; parts that arrived are left out",
    parameters: [id],
    security,
    requestBody: body(UploadPartsInput),
    responses: {
      "200": {
        description: "PUT each part to its address with exactly these headers",
        ...json(obj({ parts: list(Part), expires_at: str })),
      },
      ...problems({
        "400": "VALIDATION_FAILED",
        "409": "UPLOAD_CLOSED",
        "429": "RATE_LIMITED",
        "503": "STORE_UNAVAILABLE",
      }),
    },
  },
  {
    method: "post",
    path: "/api/v1/uploads/{id}/finish",
    operationId: "finishUpload",
    summary: "Join the parts and queue the video; safe to repeat",
    parameters: [id],
    security,
    responses: {
      "200": { description: "The upload, queued or further", ...json(Upload) },
      ...problems({
        "409": "UPLOAD_INCOMPLETE with the missing part numbers, or UPLOAD_CLOSED",
        "429": "RATE_LIMITED",
        "503": "STORE_UNAVAILABLE",
      }),
    },
  },
  {
    method: "delete",
    path: "/api/v1/uploads/{id}",
    operationId: "cancelUpload",
    summary: "Cancel an unfinished upload; safe to repeat",
    parameters: [id],
    security,
    responses: {
      "200": { description: "The upload, expired", ...json(Upload) },
      ...problems({ "409": "MOVE_REFUSED", "429": "RATE_LIMITED", "503": "STORE_UNAVAILABLE" }),
    },
  },
];
