// The contract of the Studio's first page and the seller's list: one line per endpoint.
import { MENDS, WAITS } from "@tribe/policy";
import { int, list, object, operation, orNull, str } from "../catalogue/operation";
import type { Operation } from "../shared";

const channel = { name: "channel", in: "query", required: false, schema: str };
type Get = Omit<Parameters<typeof operation>[2], "after">;
/** A read of one channel: the caller's own, or the one that is named. */
function read(path: string, line: Get, query: readonly unknown[] = []): Operation {
  const made = operation("get", `/api/v1/me/studio/${path}`, {
    ...line,
    refuses: ["VALIDATION_FAILED", "NOT_FOUND", "CHANNEL_REQUIRED"],
  });
  return { ...made, parameters: [channel, ...query] };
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
const Line = object({
  id: str,
  title: str,
  state: { type: "string", enum: ["live", "draft", "scheduled", "hidden", "held", "removed"] },
  reason: orNull(Reason),
});
/** Of one finished day in India. */
const Card = object({ day: str, views: int, watch_ms: int, followers: int, unanswered: int });

export const OPERATIONS: readonly Operation[] = [
  read("home", {
    id: "getStudioHome",
    summary:
      "Every drama of the channel with its state and the first open item its creator can mend",
    ok: object({ channel: str, card: Card, dramas: list(Line) }),
  }),
];
