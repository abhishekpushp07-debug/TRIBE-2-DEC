// The contract of the five upload doors.
import { UploadPartsInput, UploadStartInput } from "@tribe/validators";
import { idempotencyHeader } from "../../inputs/api";
import * as told from "../catalogue/operation";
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
    notes: list(str),
    bytes: int,
    part_bytes: int,
    parts_total: int,
    present: list(int),
    job: obj({ step: str, percent: int }),
    expires_at: str,
  },
  ["episode_id", "reason", "notes", "present", "job"],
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
    summary: "Start 1 to 100 uploads for my drama in one call: episodes, a trailer, covers",
    parameters: [id, idempotencyHeader],
    security,
    requestBody: body(UploadStartInput),
    responses: {
      "201": {
        description: "The uploads in the order of the files, and how to cut each file",
        ...json(obj({ uploads: list(Upload) })),
      },
      ...problems({
        "400": "VALIDATION_FAILED or IDEMPOTENCY_KEY_REQUIRED",
        "403": "REMOVED_BY_PLATFORM, or CHANNEL_PAUSED with until",
        "409": "IDEMPOTENCY_CONFLICT",
        "413": "UPLOAD_TOO_LARGE with max_bytes",
        "429":
          "UPLOAD_LIMIT with unfinished_max, with day_max and again_at, or with changes_max for the fourth new video of a released episode in a day; or RATE_LIMITED",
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
    summary:
      "Addresses for up to 100 parts, 15 minutes each; a part that arrived with this checksum is left out",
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
        "403": "REMOVED_BY_PLATFORM",
        "409":
          "UPLOAD_CLOSED, or MOVE_REFUSED for another picture while the address of a cover lives",
        "410": "UPLOAD_EXPIRED",
        "429": "UPLOAD_LIMIT when four others travel, or RATE_LIMITED",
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
        "403": "REMOVED_BY_PLATFORM",
        "409": "UPLOAD_INCOMPLETE with the missing part numbers, or UPLOAD_CLOSED",
        "410": "UPLOAD_EXPIRED",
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

const SAID = told.object({ en: str, hi: str });
const FILE = told.object({
  id: str,
  state: str,
  reason: told.orNull(str),
  note: told.orNull(str),
  duration_ms: told.orNull({ type: "integer" }),
  created_at: told.time,
  live: { type: "boolean" },
  offer: { ...told.orNull(str), enum: ["use", "back", null] },
  until: told.orNull(told.time),
});
const CHANGE = told.object({
  at: told.time,
  by: told.orNull(told.object({ id: str, name: told.orNull(str) })),
  note: told.orNull(str),
  reason: SAID,
});
const VIDEOS = told.object({ files: list(FILE), changes: list(CHANGE) });

/** The videos of one episode (files.ts). */
export const FILE_OPERATIONS = [
  told.operation("get", "/api/v1/episodes/{id}/files", {
    id: "listEpisodeFiles",
    summary: "The videos of my episode, what each can still do, and who changed it when and why",
    ok: VIDEOS,
    refuses: ["NOT_FOUND"],
  }),
  told.operation("post", "/api/v1/uploads/{id}/use", {
    id: "useUpload",
    summary: "Yes to a new video that waits, or back to one that was live in the last seven days",
    ok: VIDEOS,
    refuses: [
      "NOT_FOUND",
      "FORBIDDEN",
      "REMOVED_BY_PLATFORM",
      "CHANNEL_SUSPENDED",
      "VIDEO_NOT_READY",
      "GONE",
    ],
  }),
];
