// The contract of channels and dramas: one line per endpoint. Episodes and the public pages have their own files.
import { ChannelEdit, ChannelInput, DramaEdit, DramaInput, DramaSchedule } from "@tribe/validators";
import type { Operation } from "../shared";
import { EPISODES } from "./contract-episodes";
import { bool, int, list, object, operation, orNull, str, time } from "./operation";

const Channel = object({
  id: str,
  handle: str,
  name: str,
  bio: str,
  state: { type: "string", enum: ["active", "suspended", "closed"] },
  revision: int,
  created_at: time,
});
const Play = object({ base: str, file: str, query: str, expires_at: time });
const Shown = object({ manifest: { type: "object" }, play: orNull(Play) });
const DramaCard = object({
  id: str,
  title: str,
  language: str,
  genres: list(str),
  rating: str,
  ai_made: bool,
  completed: bool,
  published_at: time,
  cover: orNull(Shown),
});
const ChannelPage = object({
  id: str,
  handle: {
    type: "string",
    description: "The current handle, also when an older one was asked for",
  },
  name: str,
  bio: str,
  drama_count: int,
  dramas: list(DramaCard),
  next: orNull(str),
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
    summary: "Change the name, the text or the handle; an old handle keeps pointing here",
    body: ChannelEdit,
    ok: Channel,
    refuses: ["NOT_FOUND", "HANDLE_TAKEN", "MOVE_REFUSED"],
  }),
  operation("get", "/api/v1/public/channels/{handle}", {
    id: "getPublicChannel",
    summary: "A channel and 30 of its released dramas, newest first",
    after: str,
    ok: ChannelPage,
    refuses: ["NOT_FOUND"],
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
  completed: bool,
  state: { type: "string", enum: ["draft", "scheduled", "published", "hidden", "removed"] },
  held: bool,
  release_at: orNull(time),
  published_at: orNull(time),
  revision: int,
  created_at: time,
  updated_at: time,
});
const ONE = "/api/v1/dramas/{id}";
const MOVES = ["NOT_FOUND", "MOVE_REFUSED", "REMOVED_BY_PLATFORM"] as const;
const dramas = [
  operation("post", "/api/v1/dramas", {
    id: "createDrama",
    summary: "Make a draft",
    body: DramaInput,
    status: "201",
    ok: Drama,
    refuses: ["CHANNEL_REQUIRED", "REMOVED_BY_PLATFORM"],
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
    refuses: ["NOT_FOUND", "DETAILS_MISSING", "REMOVED_BY_PLATFORM"],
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
    refuses: [...MOVES, "DETAILS_MISSING"],
  }),
  operation("post", `${ONE}/schedule`, {
    id: "scheduleDrama",
    summary: "Release a drama at a time, or take the plan back with null",
    body: DramaSchedule,
    ok: Drama,
    refuses: [...MOVES, "DETAILS_MISSING"],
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
    refuses: [...MOVES, "DETAILS_MISSING"],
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

export const OPERATIONS: readonly Operation[] = [...channels, ...dramas, access, ...EPISODES];
