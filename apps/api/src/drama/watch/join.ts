// VD-506: a guest signs in. What he watched is on the server already, his list comes with the call; app.viewer_merge() (0134)
// gives both to the account in one commit, so the phone may ask as often as it likes.
import { JoinInput, validate } from "@tribe/validators";
import { db, withActor } from "../../db";
import { Refused } from "../../problem";
import type { Session } from "../../session";
import { answer, list, object, problem, text, ticketHeader, whole } from "../playback";
import type { Operation } from "../shared";
import { now } from "./limit";

/** The dramas of the list, and when each was saved: by our clock, like the watch records. */
function savedIn(body: unknown): [dramas: string[], days: number[]] {
  if (body === undefined) return [[], []];
  const said = validate(JoinInput, body);
  if (!said.ok) throw new Refused("VALIDATION_FAILED", { issues: said.issues });
  const [at, { sent, list: saved }] = [now(), said.value];
  return [
    saved.map((entry) => entry.drama),
    saved.map((entry) => Math.max(0, Math.min(at, entry.at + at - sent))),
  ];
}

interface Joined {
  moved: number;
  listed: number;
  state: "joined" | "paused" | "taken";
}
export async function join(
  session: Session,
  guest: string,
  body: unknown,
): Promise<Joined | undefined> {
  const values = [guest, ...savedIn(body)];
  const { rows } = await withActor(db(), session.ctx, (c) =>
    c.query<{ done: Joined }>(
      "select app.viewer_merge($1, $2::uuid[], $3::bigint[]) as done",
      values,
    ),
  );
  return rows[0]?.done;
}

const SENT = object({
  sent: { ...whole, description: "the phone's clock when it sends this call, in ms" },
  list: {
    ...list(object({ drama: text, at: whole })),
    maxItems: 500,
    description:
      "my list as this guest kept it, the top first; taken at the first join only. What is beyond 500 is saved one by one before",
  },
});
const JOINED = object({
  moved: { ...whole, description: "places that this call moved" },
  listed: { ...whole, description: "dramas of the list that are in the account's list now" },
  state: { enum: ["joined", "paused", "taken"] },
});
export const JOIN: Operation = {
  method: "post",
  path: "/api/v1/viewer/merge",
  operationId: "mergeGuestHistory",
  summary:
    "Give what this phone's guest watched and saved to the signed-in account, when no record of his is under way; may be repeated. Records sent later with his ticket follow",
  security: [{ session: [] }],
  parameters: [{ ...ticketHeader, required: true }],
  requestBody: { required: false, content: { "application/json": { schema: SENT } } },
  responses: {
    "200": answer(
      "The phone may delete its copy. paused: the account keeps no history, only the list was taken; taken: the guest is another's, nothing was",
      JOINED,
    ),
    "400": problem("VALIDATION_FAILED"),
    "401": problem("NOT_AUTHENTICATED, SESSION_EXPIRED or TICKET_INVALID"),
    "429": problem("RATE_LIMITED"),
    "503": problem("PLAYBACK_UNAVAILABLE"),
  },
};
