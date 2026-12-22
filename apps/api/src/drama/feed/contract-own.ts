// The contract of one viewer's own part of the feed. Every line needs a session; no change needs an Idempotency-Key, because
// each is an upsert or a delete under its natural key.
import {
  ChoicesInput,
  FollowingSeenInput,
  HIDE_REASONS,
  HideInput,
  ScreenInput,
} from "@tribe/validators";
import { Play } from "../catalogue/contract-public";
import { bool, int, list, object, operation, orNull, str, time } from "../catalogue/operation";
import type { Operation } from "../shared";

type Line = Parameters<typeof operation>[2];
export const own = (route: `${"get" | "put" | "delete"} ${string}`, line: Line): Operation => {
  const [verb, path = ""] = route.split(" ");
  const method = verb === "put" || verb === "delete" ? verb : "get";
  return { ...operation("get", path, line), method };
};
const query = (name: string, description: string) => ({
  name,
  in: "query",
  required: false,
  schema: str,
  description,
});
const Hidden = object({ hidden: bool });
const Choices = object({
  languages: list(str),
  genres: list(str),
  chosen_at: orNull(time),
  screen: {
    ...orNull(str),
    description: `The language of the app, "en" or "hi"; null follows the phone`,
  },
  screen_at: orNull(time),
});
const Fresh = object({ new: int, seen_at: orNull(time) });

const Order = object({
  fallback: bool,
  lists: list(
    object({
      list: str,
      language: str,
      genre: orNull(str),
      version: orNull(int),
      because: {
        ...orNull(str),
        description: "The title of a drama the viewer watched that brought this list in",
      },
    }),
  ),
  places: {
    ...list(int),
    description: `At most 200, best first. Each is a thousand times the number of the list in "lists" and the place in that
list, both from 0. The page of a place is the place divided by 20, plus 1. After them the shared feed goes on.`,
  },
});
const Card = object({
  drama: object({
    id: str,
    title: str,
    language: str,
    rating: str,
    cover: object({ manifest: orNull({ type: "object" }), play: orNull(Play) }),
  }),
  episode: object({
    id: str,
    number: int,
    of: int,
    position_ms: int,
    duration_ms: int,
    poster: orNull(str),
    locked: bool,
    play: orNull(Play),
  }),
  at: time,
});
const Hide = object({
  id: str,
  kind: { ...str, enum: ["drama", "channel"] },
  name: orNull(str),
  reason: { type: ["string", "null"], enum: [...HIDE_REASONS, null] },
  at: time,
});

const feed = own("get /api/v1/me/feed", {
  id: "getMyFeed",
  summary:
    "The caller's own order of places in the shared lists; trending when it cannot be made in time",
  ok: Order,
  refuses: ["VALIDATION_FAILED"],
});
const row = own("get /api/v1/me/continue", {
  id: "getContinue",
  summary: "Continue watching: one card per drama, 20 to a page, the newest first",
  ok: object({ items: list(Card), next: orNull(str) }),
  refuses: ["VALIDATION_FAILED"],
});
const hides = own("get /api/v1/me/hides", {
  id: "getHides",
  summary: "The dramas and channels the caller hid, 100 to a page",
  ok: object({ items: list(Hide), next: orNull(str) }),
  after: str,
});

export const OWN: readonly Operation[] = [
  { ...feed, parameters: [{ ...query("language", "The language of the screen"), required: true }] },
  { ...row, parameters: [query("before", "The `next` of the page before")] },
  own("delete /api/v1/me/continue/{id}", {
    id: "removeFromContinue",
    summary: "Takes a drama out of the row until it is played again; the history keeps it",
    ok: object({ removed: bool }),
    refuses: ["NOT_FOUND"],
  }),
  hides,
  own("put /api/v1/me/hides/dramas/{id}", {
    id: "putDramaHide",
    summary: "Hides a drama from every list of the caller",
    ok: Hidden,
    body: HideInput,
    refuses: ["NOT_FOUND"],
  }),
  own("delete /api/v1/me/hides/dramas/{id}", {
    id: "deleteDramaHide",
    summary: "Takes the hiding of a drama back",
    ok: Hidden,
    refuses: ["NOT_FOUND"],
  }),
  own("put /api/v1/me/hides/channels/{id}", {
    id: "putChannelHide",
    summary: "Hides every drama of a channel, also later ones",
    ok: Hidden,
    body: HideInput,
    refuses: ["NOT_FOUND"],
  }),
  own("delete /api/v1/me/hides/channels/{id}", {
    id: "deleteChannelHide",
    summary: "Takes the hiding of a channel back",
    ok: Hidden,
    refuses: ["NOT_FOUND"],
  }),
  own("delete /api/v1/me/hides", {
    id: "clearHides",
    summary: "Takes every hiding back",
    ok: Hidden,
  }),
  own("get /api/v1/me/choices", {
    id: "getChoices",
    summary: "The languages and genres the caller chose; chosen_at is null before the first answer",
    ok: Choices,
  }),
  own("put /api/v1/me/choices", {
    id: "setChoices",
    summary:
      "Chosen languages and genres; the newest chosen_at stands, whichever phone sends it last",
    ok: Choices,
    body: ChoicesInput,
  }),
  own("put /api/v1/me/choices/screen", {
    id: "setScreenLanguage",
    summary: "The language of the app, on every phone of the caller; the newest chosen_at stands",
    ok: Choices,
    body: ScreenInput,
  }),
  own("get /api/v1/me/following/seen", {
    id: "getFollowingSeen",
    summary: "How many cards of the following feed came after the caller last saw it",
    ok: Fresh,
  }),
  own("put /api/v1/me/following/seen", {
    id: "setFollowingSeen",
    summary: "The following feed was seen up to this moment; an older one changes nothing",
    ok: Fresh,
    body: FollowingSeenInput,
  }),
];
