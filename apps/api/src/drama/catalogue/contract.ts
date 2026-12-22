// The contract of channels and dramas: one line per endpoint. Episodes and the public pages have their own files.
import { ChannelEdit, ChannelInput, DramaEdit, DramaInput, DramaSchedule } from "@tribe/validators";
import type { Operation } from "../shared";
import { EPISODES, HeldTexts } from "./contract-episodes";
import { Mark, PUBLIC } from "./contract-public";
import { bool, int, list, object, operation, orNull, str, time } from "./operation";

const Channel = object({
  id: str,
  handle: str,
  name: str,
  bio: str,
  state: { type: "string", enum: ["active", "suspended", "closed"] },
  revision: int,
  created_at: time,
  held_texts: HeldTexts,
});

const channels = [
  operation("get", "/api/v1/me/channel", {
    id: "getMyChannel",
    summary: "The caller's channel",
    ok: Channel,
    refuses: ["NOT_FOUND"],
  }),
  operation("post", "/api/v1/me/channel", {
    id: "createChannel",
    summary: "Make the caller's one channel and claim its handle",
    body: ChannelInput,
    status: "201",
    ok: Channel,
    refuses: ["CHANNEL_EXISTS", "CHANNEL_ENDED", "HANDLE_TAKEN", "TEXT_REFUSED"],
  }),
  operation("patch", "/api/v1/me/channel", {
    id: "editChannel",
    summary: "Change the name, the text or the handle; an old handle keeps pointing here",
    body: ChannelEdit,
    ok: Channel,
    refuses: ["NOT_FOUND", "HANDLE_TAKEN", "TEXT_REFUSED", "MOVE_REFUSED", "CHANNEL_SUSPENDED"],
  }),
  operation("get", "/api/v1/handles/{handle}", {
    id: "askHandle",
    summary: "Whether the caller may have this handle, and never why not; 30 questions a minute",
    ok: object({ answer: { type: "string", enum: ["available", "unavailable", "invalid"] } }),
  }),
];

const Drama = object({
  id: str,
  title: str,
  synopsis: str,
  language: str,
  genres: list(str),
  rating: orNull(str),
  descriptors: list(str),
  ai_made: orNull(bool),
  free_episodes: int,
  completed: { type: "boolean", description: "The creator's word; the mark says whether it holds" },
  mark: Mark,
  planned_episodes: orNull(int),
  listed: { type: "boolean", description: "False: no public list names it, its link works" },
  next_drama_id: orNull(str),
  state: { type: "string", enum: ["draft", "scheduled", "published", "hidden", "removed"] },
  held: bool,
  release_at: orNull(time),
  published_at: orNull(time),
  revision: int,
  created_at: time,
  updated_at: time,
  held_texts: HeldTexts,
});
const ONE = "/api/v1/dramas/{id}";
const MOVES = ["NOT_FOUND", "MOVE_REFUSED", "REMOVED_BY_PLATFORM", "CHANNEL_SUSPENDED"] as const;
const dramas = [
  operation("post", "/api/v1/dramas", {
    id: "createDrama",
    summary: "Make a draft",
    body: DramaInput,
    status: "201",
    ok: Drama,
    refuses: ["CHANNEL_REQUIRED", "CHANNEL_SUSPENDED", "CHANNEL_PAUSED"],
  }),
  operation("get", "/api/v1/me/dramas", {
    id: "listMyDramas",
    summary: "The caller's dramas in every state, newest first, 30 to a page",
    after: str,
    ok: object({ dramas: list(Drama), next: orNull(str) }),
  }),
  operation("get", ONE, {
    id: "getDrama",
    summary: "One of the caller's dramas",
    ok: Drama,
    refuses: ["NOT_FOUND"],
  }),
  operation("patch", ONE, {
    id: "editDrama",
    summary: "Change the details named in the body; a 412 holds the newer drama as `current`",
    body: DramaEdit,
    ok: Drama,
    refuses: [
      ...MOVES,
      "DETAILS_MISSING",
      "DECLARATION_FINAL",
      "EPISODES_STAY_FREE",
      "RELEASE_HELD",
    ],
  }),
  operation("delete", ONE, {
    id: "deleteDrama",
    summary: "Delete a drama that never went out, with its slots and files",
    ok: object({ deleted: bool }),
    refuses: MOVES,
  }),
  operation("post", `${ONE}/release`, {
    id: "releaseDrama",
    summary: "Release a drama now",
    ok: Drama,
    refuses: [...MOVES, "CHANNEL_PAUSED", "DETAILS_MISSING", "FREE_EPISODES_FIRST", "RELEASE_HELD"],
  }),
  operation("post", `${ONE}/schedule`, {
    id: "scheduleDrama",
    summary: "Release a drama at a time, or take the plan back with null",
    body: DramaSchedule,
    ok: Drama,
    refuses: [...MOVES, "CHANNEL_PAUSED", "DETAILS_MISSING", "FREE_EPISODES_FIRST"],
  }),
  operation("post", `${ONE}/hide`, {
    id: "hideDrama",
    summary: "Take a released drama out of sight",
    ok: Drama,
    refuses: MOVES,
  }),
  operation("post", `${ONE}/show`, {
    id: "showDrama",
    summary: "Show a hidden drama again",
    ok: Drama,
    refuses: [...MOVES, "CHANNEL_PAUSED", "DETAILS_MISSING", "FREE_EPISODES_FIRST", "RELEASE_HELD"],
  }),
];

const access = operation("get", `${ONE}/access`, {
  id: "getDramaAccess",
  summary: "What the caller may play of a released drama, in ranges of episode numbers",
  ok: object({
    ranges: list(
      object({
        from: int,
        to: int,
        access: { type: "string", enum: ["free", "granted", "locked"] },
      }),
    ),
  }),
  refuses: ["VALIDATION_FAILED", "NOT_FOUND"],
});
const wait = {
  name: "wait",
  in: "query",
  required: false,
  schema: { type: "integer", minimum: 1, maximum: 500 },
  description: "A locked episode: the answer comes when it opens, at the latest after 20 seconds",
};

export const OPERATIONS: readonly Operation[] = [
  ...channels,
  ...dramas,
  { ...access, parameters: [...(access.parameters ?? []), wait] },
  ...EPISODES,
  ...PUBLIC,
];
