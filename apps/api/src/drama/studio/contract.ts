// The contract of the Studio's first page and the seller's list: one line per endpoint.
import { MENDS, WAITS } from "@tribe/policy";
import { STUDIO_STATES } from "@tribe/validators";
import { int, list, object, operation, orNull, str, time } from "../catalogue/operation";
import type { Operation } from "../shared";

const asked = (name: string, schema: object = str) => ({
  name,
  in: "query",
  required: false,
  schema,
});
type Get = Omit<Parameters<typeof operation>[2], "after">;
/** A read of one channel: the caller's own, or the one that is named. */
function read(path: string, line: Get, query: readonly unknown[] = []): Operation {
  const made = operation("get", `/api/v1/me/studio/${path}`, {
    ...line,
    refuses: ["VALIDATION_FAILED", "NOT_FOUND", "CHANNEL_REQUIRED"],
  });
  return { ...made, parameters: [asked("channel"), ...query] };
}

const Reason = object({
  code: { type: "string", enum: [...Object.keys(MENDS), ...WAITS] },
  wait: { type: "boolean", description: "Nothing to do for the creator: we or the clock end it" },
  field: orNull(str),
  episode: orNull(int),
  detail: orNull(str),
  percent: orNull(int),
  seconds_left: orNull(int),
});
const State = { type: "string", enum: STUDIO_STATES };
const Line = object({ id: str, title: str, state: State, reason: orNull(Reason) });
/** Of one finished day in India. */
const Card = object({ day: str, views: int, watch_ms: int, followers: int, unanswered: int });
const Found = object({
  kind: { type: "string", enum: ["drama", "episode"] },
  id: str,
  drama_id: str,
  number: orNull(int),
  title: str,
  drama: str,
  state: State,
  views: int,
  comments: int,
  created_at: time,
});

export const OPERATIONS: readonly Operation[] = [
  read("home", {
    id: "getStudioHome",
    summary:
      "Every drama of the channel with its state and the first open item its creator can mend",
    ok: object({ channel: str, card: Card, dramas: list(Line) }),
  }),
  read(
    "find",
    {
      id: "findInStudio",
      summary: "The channel's dramas and episodes by title or number, 50 to a page",
      ok: object({ items: list(Found), next: orNull(str) }),
    },
    [
      asked("q"),
      asked("state", State),
      asked("sort", { type: "string", enum: ["newest", "views", "comments"] }),
      asked("after"),
    ],
  ),
];
