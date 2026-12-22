// The contract of what the caller chose about his player (VD-809.05). No Idempotency-Key: a repeat is an older tap.
import { PlayerInput } from "@tribe/validators";
import { bool, object, orNull, time } from "../catalogue/operation";
import { own } from "../feed/contract-own";
import type { Operation } from "../shared";

const Choice = object({ autoplay: bool, chosen_at: orNull(time) });

export const PLAYER: readonly Operation[] = [
  own("get /api/v1/me/player", {
    id: "getPlayerChoice",
    summary: "Whether the next episode starts by itself; chosen_at is null before the first tap",
    ok: Choice,
  }),
  own("put /api/v1/me/player", {
    id: "setPlayerChoice",
    summary: "The caller's tap; the newest chosen_at stands, whichever phone sends it last",
    ok: Choice,
    body: PlayerInput,
  }),
];
