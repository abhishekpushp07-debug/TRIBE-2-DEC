// The contract lines of the sell plan and of an order (VD-619).
import { PlanInput } from "@tribe/validators";
import { bool, int, list, object, operation, orNull, str, time } from "../catalogue/operation";
import { answer, problem } from "../playback";
import type { Operation } from "../shared";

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

const read = operation("get", "/api/v1/dramas/{id}/plan", {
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
  { ...read, parameters: [...(read.parameters ?? []), at] },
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
