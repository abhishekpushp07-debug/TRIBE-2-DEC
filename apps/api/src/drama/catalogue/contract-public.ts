// The contract of the pages everyone sees. No session, the same bytes for every caller, and one 404 for all that is not there.
import { WallMember, Words } from "../wall";
import { bool, int, list, object, operation, orNull, str, time } from "./operation";

const spare = {
  ...orNull(object({ base: str, query: str })),
  description: "The same package at a second supplier, for when base does not answer",
};
export const Play = object({ base: str, file: str, query: str, expires_at: time, spare });
export const Shown = object({ manifest: { type: "object" }, play: orNull(Play) });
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
const ChannelCard = object({ id: str, handle: str, name: str });
const card = {
  id: str,
  number: int,
  season: int,
  title: str,
  duration_ms: orNull(int),
  free: bool,
  share: orNull(str),
  synopsis: orNull(str),
  poster: { ...orNull(str), description: "A file of the package; null for a locked episode" },
};
export const EpisodeCard = {
  ...object({ ...card, play: orNull(Play) }),
  required: Object.keys(card).filter((name) => name !== "synopsis"),
  description:
    "A free episode has the members synopsis and play; a locked one has neither. A play of null: ask for a pass after the age step",
};
const episodes = { episodes: list(EpisodeCard), next: orNull(int) };
const EndCard = object({ id: str, title: str, rating: str, channel: ChannelCard, cover: Shown });
const DramaPage = object({
  id: str,
  title: str,
  synopsis: str,
  language: str,
  genres: list(str),
  rating: str,
  descriptors: list(str),
  ai_made: bool,
  free_episodes: int,
  completed: bool,
  planned_episodes: orNull(int),
  age_step: {
    type: "boolean",
    description: "True: nothing here plays; ask for a pass after the age step",
  },
  next_drama_id: orNull(str),
  published_at: time,
  channel: ChannelCard,
  cover: orNull(Shown),
  trailer: orNull(Shown),
  share: orNull(str),
  total: { type: "integer", description: "The highest episode number that ever went out" },
  released: int,
  away: {
    ...list(object({ number: int, words: Words })),
    description: `The numbers up to "total" whose episodes were out and are gone, with the words for each; a number that is
neither here nor among the episodes never went out`,
  },
  wall: WallMember,
  order: {
    ...object({
      free: int,
      released: list(list(int)),
      seasons: list(list(int)),
      next_at: orNull(time),
    }),
    description: `What comes next, without a call: "released" holds runs of numbers that are out, [from, to]; a number between two
runs is away. "seasons" holds [season, its first number]. "next_at" is the time of the next release, if one is set.`,
  },
  end_card: {
    ...list(EndCard),
    description: `What follows the last episode that is out, best first: up to three dramas that play now. The phone shows the first
one that its viewer has not finished. None: show the way home.`,
  },
  ...episodes,
});
const Target = object({ id: str, number: int, title: str, free: bool });
const SharePage = object({
  drama_id: str,
  title: str,
  channel: ChannelCard,
  cover: orNull(Shown),
  episode: orNull(Target),
  wall: WallMember,
});

export const PUBLIC = [
  operation("get", "/api/v1/public/channels/{handle}", {
    id: "getPublicChannel",
    summary: "A channel and 30 of its released dramas, newest first",
    after: str,
    ok: ChannelPage,
    refuses: ["NOT_FOUND", "GONE"],
  }),
  operation("get", "/api/v1/public/dramas/{id}", {
    id: "getPublicDrama",
    summary: "A released drama with its first 50 released episodes",
    ok: DramaPage,
    refuses: ["NOT_FOUND", "GONE"],
  }),
  operation("get", "/api/v1/public/dramas/{id}/episodes", {
    id: "listPublicEpisodes",
    summary: "The next 50 released episodes after a number",
    after: { type: "integer", minimum: 0, maximum: 500 },
    ok: object(episodes),
    refuses: ["NOT_FOUND", "GONE"],
  }),
  operation("get", "/api/v1/public/s/{code}", {
    id: "openShareCode",
    summary: "What a share code leads to, with a preview",
    ok: SharePage,
    refuses: ["NOT_FOUND", "GONE"],
  }),
];
