// The contract of home, of the dramas beside a drama, and of the shelf the house picks.
import { PicksInput } from "@tribe/validators";
import { int, list, object, operation, orNull, str, time } from "../catalogue/operation";
import type { Operation } from "../shared";
import { Card, LISTS } from "./contract";
import { OWN, own } from "./contract-own";

const Shelf = object({
  kind: {
    ...str,
    description:
      "trending, fresh, picks, genre or complete; an app shows the title of a kind it does not know",
  },
  genre: orNull(str),
  title: object({ en: str, hi: str }),
  more: {
    ...orNull(object({ list: str, genre: orNull(str), version: int })),
    description: "The list behind the shelf: these cards first, then the list without them",
  },
  dramas: list(Card),
});
const home = operation("get", "/api/v1/public/home", {
  id: "getHome",
  summary:
    "Home of one language: its shelves in order with their first ten cards, and the chips with something behind them",
  ok: object({ shelves: list(Shelf), chips: object({ genres: list(str), languages: list(str) }) }),
  refuses: ["VALIDATION_FAILED"],
});
const language = { name: "language", in: "query", required: true, schema: str };

const Picks = object({
  revision: int,
  picks: list(object({ drama_id: str, starts_at: time, ends_at: time })),
});
const save = own("put /api/v1/staff/picks/{language}", {
  id: "setPicks",
  summary:
    "Saves the house shelf of a language as a whole; If-Match is the revision that was read, 0 for the first",
  ok: Picks,
  body: PicksInput,
  refuses: ["FORBIDDEN", "NOT_FOUND", "PRECONDITION_REQUIRED", "REVISION_CHANGED"],
});
const match = { name: "If-Match", in: "header", required: true, schema: str };

const SHELVES: readonly Operation[] = [
  { ...home, parameters: [language] },
  operation("get", "/api/v1/public/dramas/{id}/related", {
    id: "getRelated",
    summary: "Twenty dramas beside a drama; one in another language shows it by its own language",
    ok: object({ language: str, dramas: list(Card) }),
    refuses: ["NOT_FOUND"],
  }),
  own("get /api/v1/staff/picks/{language}", {
    id: "getPicks",
    summary: "The house shelf of a language with its revision",
    ok: Picks,
    refuses: ["FORBIDDEN", "NOT_FOUND"],
  }),
  { ...save, parameters: [...(save.parameters ?? []), match] },
];
/** Everything of this folder. */
export const OPERATIONS: readonly Operation[] = [...LISTS, ...OWN, ...SHELVES];
