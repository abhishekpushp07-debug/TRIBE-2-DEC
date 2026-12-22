// The contract of a drama's walk and of what people ask for (VD-612). A number of people below ten is null.
import { answer, list, object, orNull, problem, text, time, whole } from "../playback";
import type { Operation } from "../shared";

export const day = { type: "string", format: "date" };
export const people = {
  ...orNull(whole),
  description: "Each person once; null when they are fewer than ten",
};
const drama = { name: "id", in: "path", required: true, schema: text };
export const week = {
  name: "week",
  in: "query",
  required: false,
  schema: day,
  description: "The Monday of a week in India; without it all time",
};

const FEW_GROUP = {
  type: ["string", "null"],
  enum: ["went_on", "stayed", null],
  description: "The group of fewer than ten people for whom went_on is null",
};
const WALK = object({
  as_of: time,
  week: orNull(day),
  weeks: list(day),
  episodes: list(object({ number: whole, people, went_on: people, few: FEW_GROUP })),
  loss: {
    ...orNull(object({ episode: whole, of_100: whole })),
    description:
      "The episode after which most stop, of those a hundred people watched; null when there is none",
  },
  walls: list(
    object({
      after: whole,
      since: time,
      until: orNull(time),
      finished: people,
      saw: people,
      tapped: people,
      opened: people,
    }),
  ),
});
const INTEREST = object({
  as_of: time,
  days: list(
    object({
      day,
      finished: people,
      asked: people,
      episodes: list(object({ number: whole, people: whole, of_100: orNull(whole) })),
    }),
  ),
});

/** One page of a drama's numbers: for those who may read them, and as if there were no drama for everybody else. */
export const page = (
  name: string,
  {
    schema,
    ...words
  }: Pick<Operation, "operationId" | "summary" | "parameters"> & { schema: unknown },
): Operation => ({
  method: "get",
  path: `/api/v1/studio/dramas/{id}/${name}`,
  ...words,
  security: [{ session: [] }],
  parameters: [drama, ...(words.parameters ?? [])],
  responses: {
    "200": answer("The numbers, counted up to as_of", schema),
    "400": problem("VALIDATION_FAILED"),
    "401": problem("NOT_AUTHENTICATED or SESSION_EXPIRED"),
    "404": problem("NOT_FOUND"),
  },
});
const days = {
  name: "days",
  in: "query",
  required: true,
  schema: { type: "string", enum: ["7", "28", "90"] },
};
export const WALK_PAGES: readonly Operation[] = [
  page("walk", {
    operationId: "studioWalk",
    summary:
      "How people walk from episode to episode, by the week they started in, and what the wall does",
    parameters: [week],
    schema: WALK,
  }),
  page("interest", {
    operationId: "studioInterest",
    summary: "Which locked episodes people tapped or asked for, day by day",
    parameters: [days],
    schema: INTEREST,
  }),
];
