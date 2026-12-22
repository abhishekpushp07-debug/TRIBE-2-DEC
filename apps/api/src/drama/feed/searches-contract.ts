// The contract of suggestions, trending words and a member's own searches.
import {
  ClearSearchesInput,
  SearchSettingsInput,
  SearchesInput,
  SuggestQuery,
  TrendingQuery,
} from "@tribe/validators";
import { bool, int, list, object, operation, orNull, str, time } from "../catalogue/operation";
import type { Operation } from "../shared";
import { signed } from "../social/contract";

type Schema = typeof SearchesInput | typeof ClearSearchesInput | typeof SearchSettingsInput;
function body(schema: Schema): NonNullable<Parameters<typeof signed>[1]["body"]> {
  const made = schema.toJSONSchema({ io: "input" });
  delete made.$schema; // the surrounding document supplies the dialect
  return made;
}
type Asked = NonNullable<Operation["parameters"]>;
function queryOf(schema: typeof SuggestQuery | typeof TrendingQuery): Asked {
  const { properties = {}, required = [] } = schema.toJSONSchema({ io: "input" });
  return Object.entries(properties).map(([name, member]) => ({
    name,
    in: "query",
    required: required.includes(name),
    schema: member,
  }));
}

const Suggestions = object({
  suggestions: {
    ...list(
      object({
        kind: { enum: ["drama", "channel", "word"] },
        text: str,
        id: { ...orNull(str), description: "Of the drama or channel; a word opens a search" },
      }),
    ),
    description: "Up to 8, the best watched first. None while the service sheds load",
  },
});
const Play = object({ base: str, file: str, query: str, expires_at: time });
const Trending = object({
  made_at: { ...orNull(time), description: "When these were counted, or null before the first" },
  words: list(
    object({
      text: str,
      rising: { ...bool, description: "More than twice as many people as yesterday by this hour" },
      cover: object({ manifest: { type: "object" }, play: orNull(Play) }),
    }),
  ),
});
const Mine = object({
  paused: bool,
  months: { ...orNull(int), description: "Searches older than this are erased; null keeps them" },
  searches: {
    ...list(object({ word: str, at: time })),
    description: "The last 20 words, the newest first, each once",
  },
});

const PATH = "/api/v1/me/searches";
export const WORD_OPERATIONS: readonly Operation[] = [
  {
    ...operation("get", "/api/v1/public/suggest", {
      id: "suggestWords",
      summary: "Titles, channels and popular words for the start of a word",
      ok: Suggestions,
      refuses: ["VALIDATION_FAILED"],
    }),
    parameters: queryOf(SuggestQuery),
  },
  {
    ...operation("get", "/api/v1/public/trending-words", {
      id: "getTrendingWords",
      summary: "The words most people of one language search for today",
      ok: Trending,
      refuses: ["VALIDATION_FAILED"],
    }),
    parameters: queryOf(TrendingQuery),
  },
  signed(`GET ${PATH}`, {
    id: "getMySearches",
    summary: "My own searches: nobody else reads them",
    ok: Mine,
  }),
  signed(`POST ${PATH}`, {
    id: "keepMySearches",
    summary:
      "Keeps what I typed, once per word; nothing while paused, and nothing of a cleared time",
    ok: Mine,
    body: body(SearchesInput),
    refuses: "VALIDATION_FAILED",
  }),
  signed(`POST ${PATH}/clear`, {
    id: "clearMySearches",
    summary: "Removes one word, or the last hour, the last day or all, for good and on every phone",
    ok: Mine,
    body: body(ClearSearchesInput),
    refuses: "VALIDATION_FAILED",
  }),
  signed(`PUT ${PATH}/settings`, {
    id: "setMySearches",
    summary: "Pauses my search history, or erases searches older than 3, 18 or 36 months",
    ok: Mine,
    body: body(SearchSettingsInput),
    refuses: "VALIDATION_FAILED",
  }),
];
