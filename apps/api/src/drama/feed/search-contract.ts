// The contract of the search and of a drama's other names.
import { NamesInput, SearchQuery } from "@tribe/validators";
import { bool, int, list, object, operation, orNull, str, time } from "../catalogue/operation";
import type { Operation } from "../shared";
import { WallMember } from "../wall";

const NAME = { name: str, language: str };
const Play = object({ base: str, file: str, query: str, expires_at: time });
const Places = list(object({ from: int, to: int }));
const Card = object({
  id: str,
  title: str,
  title_other: {
    ...orNull(object(NAME)),
    description: "The title in a second language, or null",
  },
  typed: {
    ...orNull(object({ whole: bool, title: Places, other: Places })),
    description:
      "The typed words in title and in title_other, always whole words, as places in UTF-16 units; whole: the text is the drama's whole name. Null in a list that is not made of the text",
  },
  language: str,
  genres: list(str),
  rating: str,
  episodes: { ...int, description: "How many episodes are out" },
  length_ms: { ...int, description: "The length of all of them together" },
  completed: bool,
  cover: object({ manifest: { type: "object" }, play: orNull(Play) }),
  channel: object({ id: str, handle: str, name: str }),
  published_at: time,
  wall: WallMember,
});
const SearchPage = object({
  q: { ...str, description: "The text as it was searched: small letters, single spaces, no signs" },
  said: {
    ...orNull(str),
    description:
      "The first drama holds these words instead of the typed ones. exact=1 searches those alone",
  },
  episode: {
    ...orNull(
      object({ number: int, state: { enum: ["free", "locked", "later"] }, id: orNull(str) }),
    ),
    description: "The episode the text names, of the first drama; later: it is not out",
  },
  channels: list(
    object({
      id: str,
      handle: str,
      name: str,
      whole: { ...bool, description: "The text is its name or handle" },
      followers: int,
      drama_count: int,
      dramas: {
        ...list(Card),
        description: "The first dramas of its page, for a channel asked for by its name or handle",
      },
    }),
  ),
  dramas: {
    ...list(Card),
    description: "Up to 20. Fewer when some were taken away meanwhile, so go on until next is null",
  },
  next: orNull(str),
  age_step: {
    ...orNull(str),
    description:
      "A UA16 drama has the text as its whole name. The app says so without its name and opens the age step with this id; after it, ua16=1 finds the drama",
  },
  empty: {
    ...orNull(
      object({
        maybe: { ...orNull(str), description: "A title within two letters: did you mean" },
        without: {
          ...orNull(object({ filter: str, dramas: int })),
          description: "The filter to take off, and how many dramas that shows, counted to 10,000",
        },
        instead: {
          ...object({ language: str, genre: orNull(str), dramas: list(Card) }),
          description:
            "Up to 9 dramas to start now, of a genre or language the text names, or else in its script",
        },
      }),
    ),
    description: "Only when nothing was found",
  },
});

const queryOf = (): NonNullable<Operation["parameters"]> => {
  const { properties = {} } = SearchQuery.toJSONSchema({ io: "input" });
  return Object.entries(properties).map(([name, schema]) => ({
    name,
    in: "query",
    required: false,
    schema,
  }));
};
const names = {
  title: orNull(object(NAME)),
  spellings: list(str),
  actors: list(str),
  story: list(str),
};
const Names = object({
  ...names,
  held: { ...list(str), description: "Those with a blocked word: nobody finds or sees them" },
});

export const SEARCH_OPERATIONS: readonly Operation[] = [
  {
    ...operation("get", "/api/v1/public/search", {
      id: "searchDramas",
      summary: "Dramas and channels for a typed text and filters, the best match first",
      ok: SearchPage,
      refuses: ["VALIDATION_FAILED"],
    }),
    parameters: queryOf(),
  },
  operation("get", "/api/v1/dramas/{id}/names", {
    id: "getDramaNames",
    summary: "What else the creator calls this drama: every one of these names finds it",
    ok: Names,
    refuses: ["NOT_FOUND"],
  }),
  operation("post", "/api/v1/dramas/{id}/names", {
    id: "setDramaNames",
    summary:
      "Replaces the other names of a drama: a second title, 5 spellings, 10 actors, 5 story words",
    body: NamesInput,
    ok: Names,
    refuses: ["NOT_FOUND", "CHANNEL_SUSPENDED", "REMOVED_BY_PLATFORM"],
  }),
];
