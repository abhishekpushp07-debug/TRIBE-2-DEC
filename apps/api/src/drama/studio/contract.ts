// The contract of the Studio's first page and the seller's list, and of the sell plan and an order (VD-619): one line per endpoint.
import { MENDS, WAITS } from "@tribe/policy";
import { PlanInput, STUDIO_STATES } from "@tribe/validators";
import { bool, int, list, object, operation, orNull, str, time } from "../catalogue/operation";
import { answer, problem } from "../playback";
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

const VERSION = object({
  version: int,
  state: { type: "string", enum: ["planned", "on", "off"] },
  from_episode: int,
  block_size: orNull(int),
  price_rupees: int,
  currency: str,
  access_days: orNull(int),
  created_at: time,
});
const PLAN = object({
  versions: list(VERSION),
  blocks: list(object({ from: int, to: int, episodes: int })),
  lowest_from_episode: int,
  sales_open: bool,
});
const ORDER = object({ id: str, price_rupees: int, currency: str, access_days: orNull(int) });

const plan = operation("get", "/api/v1/dramas/{id}/plan", {
  id: "getSellPlan",
  summary:
    "The sell plan of an own drama: its versions, newest first, up to now or to a past moment",
  ok: PLAN,
  refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND"],
});
// The supplier's own call: no session, and a signature over the whole body in place of one.
const event: Operation = {
  method: "post",
  path: "/api/v1/payments/events",
  operationId: "takePaymentEvent",
  summary:
    "One signed message of the payment supplier. Without a supplier there is no such address",
  parameters: [{ name: "X-Pay-Signature", in: "header", required: true, schema: str }],
  requestBody: {
    required: true,
    content: {
      "application/json": { schema: object({ merchant: str, eventId: str, kind: str, ref: str }) },
    },
  },
  responses: {
    "200": answer("Kept: accepted, duplicate or review", object({ result: str })),
    "401": problem("SIGNATURE_INVALID"),
    "404": problem("NOT_FOUND"),
    "429": problem("RATE_LIMITED"),
    "503": problem("INTAKE_UNAVAILABLE"),
  },
};
const at = { name: "at", in: "query", required: false, schema: time };

export const SELL_OPERATIONS: readonly Operation[] = [
  { ...plan, parameters: [...(plan.parameters ?? []), at] },
  operation("patch", "/api/v1/dramas/{id}/plan", {
    id: "changeSellPlan",
    summary: "Save the terms, or switch the saved plan on or off; every change is a new version",
    body: PlanInput,
    ok: PLAN,
    refuses: [
      "FORBIDDEN",
      "CHANNEL_SUSPENDED",
      "REMOVED_BY_PLATFORM",
      "NOT_FOUND",
      "MOVE_REFUSED",
      "EPISODES_STAY_FREE",
    ],
  }),
  operation("post", "/api/v1/dramas/{id}/order", {
    id: "placeOrder",
    summary:
      "Order a drama whose creator switched its plan on. No money moves: a stand-in takes it, and only on a test machine",
    status: "201",
    ok: ORDER,
    refuses: ["NOT_FOUND", "MOVE_REFUSED"],
  }),
  event,
];
