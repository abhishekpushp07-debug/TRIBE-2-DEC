// The contract of a creator's episode slots.
import {
  EpisodeEdit,
  EpisodeRange,
  EpisodeSchedule,
  EpisodesInput,
  EpisodesOrder,
  EpisodesRename,
} from "@tribe/validators";
import { bool, int, list, object, operation, orNull, str, time } from "./operation";

/** VD-223: words the caller wrote that nobody else reads before they have passed. */
export const HeldTexts = list(
  object({
    field: { type: "string", enum: ["title", "synopsis", "name", "bio"] },
    reason: {
      type: "string",
      enum: ["WORD", "LINK", "NUMBER", "UPI", "LANGUAGE", "PERSON"],
      description: "LANGUAGE: a person reads it; PERSON: a person refused it",
    },
    text: str,
  }),
);
const Episode = object({
  id: str,
  number: int,
  season: int,
  title: str,
  synopsis: str,
  rating: { ...orNull(str), description: "Null: the drama's own" },
  descriptors: list(str),
  state: { type: "string", enum: ["draft", "scheduled", "published", "hidden", "removed"] },
  held: bool,
  video_ready: bool,
  waiting: {
    type: ["string", "null"],
    enum: [
      "VIDEO_NOT_READY",
      "DETAILS_MISSING",
      "RELEASE_HELD",
      "FREE_EPISODES_FIRST",
      "RELEASE_MISSED",
      null,
    ],
    description:
      "What keeps a scheduled episode from going out. DETAILS_MISSING: a new video asks again whether AI made it",
  },
  release_at: orNull(time),
  published_at: orNull(time),
  revision: int,
  held_texts: HeldTexts,
});
const Episodes = object({ episodes: list(Episode) });
const ALL = "/api/v1/dramas/{id}/episodes";
const EDITS = ["NOT_FOUND", "REMOVED_BY_PLATFORM", "CHANNEL_SUSPENDED"] as const;
const MOVES = [...EDITS, "MOVE_REFUSED"] as const;
const SEASONS = "SEASON_BACKWARDS";

export const EPISODES = [
  operation("get", ALL, {
    id: "listEpisodes",
    summary: "Every slot of one of the caller's dramas",
    ok: Episodes,
    refuses: ["NOT_FOUND"],
  }),
  operation("post", ALL, {
    id: "addEpisodes",
    summary:
      "Make 1 to 100 slots; one without a number gets the lowest free number, one without a season that of the slot before it",
    body: EpisodesInput,
    status: "201",
    ok: Episodes,
    refuses: [...EDITS, "EPISODE_NUMBER_TAKEN", "EPISODES_FULL", SEASONS],
  }),
  operation("post", `${ALL}/rename`, {
    id: "renameEpisodes",
    summary: "Change the title or season of 1 to 100 slots, all or none",
    body: EpisodesRename,
    ok: Episodes,
    refuses: [...EDITS, SEASONS],
  }),
  operation("post", `${ALL}/order`, {
    id: "orderEpisodes",
    summary:
      "Give the named drafts, in this order, the numbers they hold between them, each with its season",
    body: EpisodesOrder,
    ok: Episodes,
    refuses: [...MOVES, "EPISODE_NUMBER_FROZEN"],
  }),
  operation("patch", `${ALL}/{episode}`, {
    id: "editEpisode",
    summary: "Change one slot; a released episode keeps its number",
    body: EpisodeEdit,
    ok: Episode,
    refuses: [
      ...EDITS,
      "EPISODE_NUMBER_TAKEN",
      "EPISODE_NUMBER_FROZEN",
      SEASONS,
      "DETAILS_MISSING",
      "DECLARATION_FINAL",
    ],
  }),
  operation("post", `${ALL}/release`, {
    id: "releaseEpisodes",
    summary: "Release a range now, all or none",
    body: EpisodeRange,
    ok: Episodes,
    refuses: [...MOVES, "VIDEO_NOT_READY", "FREE_EPISODES_FIRST", "RELEASE_HELD"],
  }),
  operation("post", `${ALL}/schedule`, {
    id: "scheduleEpisodes",
    summary: "Release a range at a time, or take the plan back with null",
    body: EpisodeSchedule,
    ok: Episodes,
    refuses: MOVES,
  }),
  operation("post", `${ALL}/hide`, {
    id: "hideEpisodes",
    summary: "Take a range out of sight; the numbers stay",
    body: EpisodeRange,
    ok: Episodes,
    refuses: [...MOVES, "FREE_EPISODES_FIRST"],
  }),
  operation("post", `${ALL}/show`, {
    id: "showEpisodes",
    summary: "Show a hidden range again",
    body: EpisodeRange,
    ok: Episodes,
    refuses: [...MOVES, "VIDEO_NOT_READY", "FREE_EPISODES_FIRST", "RELEASE_HELD"],
  }),
];
