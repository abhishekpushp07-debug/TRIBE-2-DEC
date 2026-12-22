// The contract of the five caption doors.
import type { ErrorCode } from "@tribe/policy";
import { CaptionMend, LANGUAGES } from "@tribe/validators";
import { int, list, object, operation, orNull, str, time } from "../catalogue/operation";
import type { Operation } from "../shared";

const language = { type: "string", enum: LANGUAGES };
const state = {
  type: "string",
  enum: ["unchecked", "passed", "held", "waiting"],
  description:
    "unchecked: nobody else sees it before its words were read; held: something in held_lines stops it; waiting: nobody has signed the words of the language in held_lines yet, and then it goes out by itself",
};
const saved = { language, version: int, state, held_lines: list(int) };
const line = object({
  start_ms: int,
  end_ms: int,
  text: {
    type: "string",
    description: "Rows of plain text; <b> and <i> with their ends are the only marks",
  },
});
const version = object({
  version: int,
  state: { type: "string", enum: [...state.enum, "removed"] },
  at: time,
  by: { ...orNull(str), description: "Null: a machine" },
});
const live = { ...orNull(int), description: "The version that everybody sees" };

const TRACK = "/api/v1/dramas/{id}/episodes/{episode}/captions/{language}";
/** What may be wrong with the lines themselves: the answer names the reason and the place. */
const BROKEN: readonly ErrorCode[] = ["NOT_FOUND", "CAPTIONS_BROKEN"];
const CLOSED: readonly ErrorCode[] = [
  "CHANNEL_SUSPENDED",
  "CHANNEL_PAUSED",
  "REMOVED_BY_PLATFORM",
  "RULES_NOT_ACCEPTED",
  "UPLOAD_LIMIT",
];
const one = operation("get", TRACK, {
  id: "getCaptions",
  summary: "One track of mine: the lines of its newest version, or of ?version=, and its history",
  ok: object({ ...saved, live, lines: list(line), versions: list(version) }),
  refuses: ["NOT_FOUND", "VALIDATION_FAILED"],
});
const upload = operation("put", TRACK, {
  id: "putCaptions",
  summary:
    "A SubRip or WebVTT file in UTF-8 or UTF-16, up to 1 MB, as the captions of one language; If-Match replaces the version it names",
  ok: object(saved),
  refuses: [
    ...BROKEN,
    ...CLOSED,
    "VALIDATION_FAILED",
    "UPLOAD_TOO_LARGE",
    "LANGUAGE_DOUBT",
    "TRACK_EXISTS",
    "REVISION_CHANGED",
  ],
});

export const CAPTION_OPERATIONS: readonly Operation[] = [
  operation("get", "/api/v1/dramas/{id}/captions", {
    id: "listCaptions",
    summary: "The caption tracks of my drama, by episode and language",
    ok: object({ tracks: list(object({ episode_id: str, number: int, ...saved, live })) }),
  }),
  {
    ...one,
    parameters: [
      ...(one.parameters ?? []),
      { name: "version", in: "query", required: false, schema: { ...int, minimum: 1 } },
    ],
  },
  {
    ...upload,
    parameters: [
      ...(upload.parameters ?? []),
      { name: "If-Match", in: "header", required: false, schema: str },
      { name: "sure", in: "query", required: false, schema: { type: "string", enum: ["1"] } },
    ],
    requestBody: {
      required: true,
      content: { "application/octet-stream": { schema: { type: "string", format: "binary" } } },
    },
  },
  operation("patch", TRACK, {
    id: "mendCaptions",
    summary:
      "Change some lines of my track, or bring an older version back; both make a new version",
    ok: object(saved),
    body: CaptionMend,
    refuses: [...BROKEN, ...CLOSED],
  }),
  operation("delete", TRACK, {
    id: "removeCaptions",
    summary: "Take the captions of one language away",
    ok: object(saved),
    refuses: ["NOT_FOUND", "VALIDATION_FAILED", "CHANNEL_SUSPENDED", "REMOVED_BY_PLATFORM"],
  }),
];
