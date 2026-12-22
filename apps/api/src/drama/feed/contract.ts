// The contract of the feed. No session, the same bytes for every caller; the words of a query are those of FeedQuery.
import { FeedQuery } from "@tribe/validators";
import { bool, int, list, object, operation, orNull, str, time } from "../catalogue/operation";
import type { Operation } from "../shared";

const Play = object({ base: str, file: str, query: str, expires_at: time });
const Card = object({
  id: str,
  title: str,
  language: str,
  genres: list(str),
  rating: str,
  ai_made: bool,
  completed: bool,
  published_at: time,
  channel: object({ id: str, handle: str, name: str }),
  cover: object({ manifest: { type: "object" }, play: orNull(Play) }),
  episode: {
    ...object({
      id: str,
      number: int,
      duration_ms: orNull(int),
      poster: orNull(str),
      play: orNull(Play),
    }),
    description: "The first episode, which is always free. A UA16 drama names no address here",
  },
});
const FeedPage = object({
  version: {
    type: "integer",
    description:
      "Ask for the next page of this version. Another number than the asked one: that version is gone",
  },
  total: { type: "integer", description: "How many dramas the list holds" },
  next: { ...orNull(int), description: "The next page, or null at the end of the list" },
  dramas: {
    ...list(Card),
    description:
      "Up to 20. Fewer when some were taken away since the list was made, so go on until next is null",
  },
});

type Parameters = NonNullable<Operation["parameters"]>;
function asked(): Parameters {
  const { properties = {}, required = [] } = FeedQuery.toJSONSchema({ io: "input" });
  return Object.entries(properties).map(([name, schema]) => ({
    name,
    in: "query",
    required: required.includes(name),
    schema,
  }));
}

export const OPERATIONS: readonly Operation[] = [
  {
    ...operation("get", "/api/v1/public/feed", {
      id: "getFeedPage",
      summary:
        "One page of a shared list of dramas: the feed or a genre of it, the newest, or those rated UA16",
      ok: FeedPage,
      refuses: ["VALIDATION_FAILED"],
    }),
    parameters: asked(),
  },
];
