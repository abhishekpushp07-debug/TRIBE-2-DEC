// The contract of channels and dramas: one line per endpoint. Episodes and the public pages have their own files.
import {
  AppealInput,
  ChannelEdit,
  ChannelInput,
  DramaEdit,
  DramaInput,
  DramaSchedule,
} from "@tribe/validators";
import type { Operation } from "../shared";
import { EPISODES } from "./contract-episodes";
import { PUBLIC } from "./contract-public";
import { bool, int, list, object, operation, orNull, str, time } from "./operation";

const Channel = object({
  id: str,
  handle: str,
  name: str,
  bio: str,
  state: { type: "string", enum: ["active", "suspended", "closed"] },
  verified: bool,
  revision: int,
  created_at: time,
  waiting: {
    ...orNull(
      object({
        name: str,
        state: { type: "string", enum: ["waiting", "refused"] },
        due_at: time,
        appeal: orNull(str),
      }),
    ),
    description:
      "A name that a person looks at before anyone sees it: until when, and where to say something to it",
  },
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
    refuses: ["CHANNEL_EXISTS", "HANDLE_TAKEN"],
  }),
  operation("patch", "/api/v1/me/channel", {
    id: "editChannel",
    summary:
      "Change the name, the text or the handle; an old handle keeps pointing here. 202: the name waits for a person",
    body: ChannelEdit,
    ok: Channel,
    also: "202",
    refuses: ["NOT_FOUND", "HANDLE_TAKEN", "MOVE_REFUSED", "CHANNEL_SUSPENDED"],
  }),
  operation("post", "/api/v1/me/channel/name/appeal", {
    id: "appealName",
    summary: "Say why the name that waits is yours; after a no, another person looks once more",
    body: AppealInput,
    ok: Channel,
    refuses: ["NOT_FOUND", "MOVE_REFUSED"],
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
  ai_locked: {
    type: "boolean",
    description: "True: the AI label is on and its creator cannot take it off",
  },
  free_episodes: int,
  completed: bool,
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
});
const ONE = "/api/v1/dramas/{id}";
const MOVES = ["NOT_FOUND", "MOVE_REFUSED", "REMOVED_BY_PLATFORM", "CHANNEL_SUSPENDED"] as const;
const RELEASE = [
  ...MOVES,
  "DETAILS_MISSING",
  "PERSON_CONSENT_MISSING",
  "FREE_EPISODES_FIRST",
] as const;
const dramas = [
  operation("post", "/api/v1/dramas", {
    id: "createDrama",
    summary: "Make a draft",
    body: DramaInput,
    status: "201",
    ok: Drama,
    refuses: ["CHANNEL_REQUIRED", "CHANNEL_SUSPENDED"],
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
    summary: "Change the details named in the body",
    body: DramaEdit,
    ok: Drama,
    refuses: [
      ...MOVES,
      "DETAILS_MISSING",
      "DECLARATION_FINAL",
      "AI_MARK_FOUND",
      "EPISODES_STAY_FREE",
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
    refuses: RELEASE,
  }),
  operation("post", `${ONE}/schedule`, {
    id: "scheduleDrama",
    summary: "Release a drama at a time, or take the plan back with null",
    body: DramaSchedule,
    ok: Drama,
    refuses: RELEASE,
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
    refuses: RELEASE,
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
  refuses: ["NOT_FOUND"],
});

export const OPERATIONS: readonly Operation[] = [
  ...channels,
  ...dramas,
  access,
  ...EPISODES,
  ...PUBLIC,
];
