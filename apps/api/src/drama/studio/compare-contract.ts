// The contract of the comparison and of the usual range (VD-617).
import { bool, int, list, object, orNull, str, time } from "../catalogue/operation";
import { own } from "../feed/contract-own";
import type { Operation } from "../shared";

const number = { type: "number" };
const share = (description: string) => ({ ...orNull(number), description });
const query = (name: string, schema: object, description: string) => ({
  name,
  in: "query",
  required: false,
  schema,
  description,
});
const Best = {
  ...orNull(str),
  description: "The id of the one with most, or null: one is not finished yet, or two are equal",
};
const Item = object({
  id: str,
  title: str,
  drama: { ...str, description: "The title of the drama" },
  number: { ...orNull(int), description: "The number of an episode" },
  released_at: orNull(time),
  complete: {
    ...bool,
    description: "false: it was not out for all of the period, so it is not finished yet",
  },
  views: int,
  watched_ms: { ...int, description: "Milliseconds of the episodes that were shown" },
  finish_share: share("Plays to the end by plays begun; null without a play"),
  next_share: share("The share that went on to the next episode; null while it is not counted"),
  average: {
    ...orNull(object({ units: int, views: number, watched_ms: int })),
    description: "A whole day in which it was open, and how many there were; null for hours",
  },
  line: list(
    object({
      at: { ...int, description: "The place in the period, from 1" },
      views: { ...orNull(int), description: "null: fewer than ten people in this hour" },
      watched_ms: orNull(int),
      closed: { ...bool, description: "It was hidden or held, so this is no fall" },
    }),
  ),
});
const compare = own("get /api/v1/me/studio/compare", {
  id: "compareDramas",
  summary:
    "Two to five dramas or episodes of one channel over the same days, or each from its own release",
  ok: object({
    unit: { ...str, enum: ["hour", "day"] },
    units: int,
    counted_to: time,
    items: list(Item),
    best: object({ views: Best, watched_ms: Best, finish_share: Best, next_share: Best }),
  }),
  refuses: ["VALIDATION_FAILED", "NOT_FOUND"],
});
const day = { ...str, format: "date" };
const usual = own("get /api/v1/me/studio/dramas/{id}/usual", {
  id: "getUsual",
  summary: "Each episode's views beside what is usual for its drama at the same age",
  ok: object({
    counted_to: time,
    episodes: list(
      object({
        id: str,
        number: int,
        title: str,
        hours: { ...int, description: "The hours since its release that are held side by side" },
        views: int,
        usual: orNull(object({ from: int, to: int })),
        mark: { ...orNull(str), enum: ["better", "usual", "worse", null] },
        why: { ...orNull(str), enum: ["few_episodes", "too_new", "closed", null] },
      }),
    ),
  }),
  refuses: ["NOT_FOUND"],
});

export const COMPARE: readonly Operation[] = [
  {
    ...compare,
    parameters: [
      query("dramas", str, "Two to five ids with commas between them"),
      query("episodes", str, "The same with episodes, in place of dramas"),
      query("first", { ...str, enum: ["24h", "7d", "28d"] }, "So long from each one's release"),
      query("from", day, "Or the same days for all: the first of them, in India"),
      query("to", day, "The last of them, at the latest yesterday"),
    ],
  },
  usual,
];
