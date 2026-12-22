// The contract of a drama's walk and of what people ask for (VD-612). A number of people below ten is null.
import { int, list, object, operation, orNull, str, time } from "../catalogue/operation";
import type { Operation } from "../shared";

export const day = { type: "string", format: "date" };
export const people = {
  ...orNull(int),
  description: "Each person once; null when they are fewer than ten",
};
export const week = {
  name: "week",
  in: "query",
  required: false,
  schema: day,
  description: "The Monday of a week in India; without it all time",
};
type Line = Omit<Parameters<typeof operation>[2], "refuses">;
/** A page of one drama's numbers. Who may not read them hears that there is no such drama. */
export function page(name: string, line: Line, query: readonly unknown[]): Operation {
  const made = operation("get", `/api/v1/me/studio/dramas/{id}/${name}`, {
    ...line,
    refuses: ["VALIDATION_FAILED", "NOT_FOUND"],
  });
  return { ...made, parameters: [...(made.parameters ?? []), ...query] };
}

const Step = object({
  number: int,
  people,
  went_on: people,
  few: {
    ...orNull(str),
    enum: ["went_on", "stayed", null],
    description: "The group of fewer than ten people for whom went_on is null",
  },
});
const Wall = object({
  after: int,
  since: time,
  until: orNull(time),
  finished: people,
  saw: people,
  tapped: people,
  opened: people,
});
const Wish = object({ number: int, people: int, of_100: orNull(int) });

export const WALK_PAGES: readonly Operation[] = [
  page(
    "walk",
    {
      id: "getDramaWalk",
      summary:
        "How people walk from episode to episode, all or by the week they began, and what the wall does",
      ok: object({
        as_of: time,
        week: orNull(day),
        weeks: list(day),
        episodes: list(Step),
        loss: {
          ...orNull(object({ episode: int, of_100: int })),
          description: "The episode after which most stop, of those that a hundred people watched",
        },
        walls: list(Wall),
      }),
    },
    [week],
  ),
  page(
    "interest",
    {
      id: "getDramaInterest",
      summary: "Which locked episodes people tapped or asked for, day by day",
      ok: object({
        as_of: time,
        days: list(object({ day, finished: people, asked: people, episodes: list(Wish) })),
      }),
    },
    [
      {
        name: "days",
        in: "query",
        required: true,
        schema: { type: "string", enum: ["7", "28", "90"] },
      },
    ],
  ),
];
