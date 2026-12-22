// VD-319.02 to VD-319.04: an account plays locked episodes on two phones at once (0186). A phone takes a place with its pass and
// keeps it by what its watch records say, so a playing phone makes no call more than before.
import { setTimeout as sleep } from "node:timers/promises";
import type { PoolClient } from "pg";
import { db } from "../../db";
import { Refused } from "../../problem";
import { isId } from "../shared";
import { fits } from "../watch/check";

const PLACES = 2;
/** A phone as its owner knows it, from the list of signed-in phones. */
export interface Phone {
  id: string;
  name: string | null;
}
/** Other phones hold both places. Thrown inside the transaction, so that the noted pass goes with it. */
export class PlacesTaken extends Refused {
  readonly phones: readonly Phone[];
  constructor(phones: readonly Phone[]) {
    super("PHONE_LIMIT", { limit: PLACES, phones });
    this.phones = phones;
  }
}
/** `instead` is the phone the viewer ends with one tap. */
export async function takePlace(
  c: PoolClient,
  session: string,
  instead: string | null,
): Promise<void> {
  const { rows } = await c.query<Phone>("select * from app.take_place($1, $2)", [session, instead]);
  if (rows.length > 0) throw new PlacesTaken(rows);
}

/** For how many seconds a place is kept after a phone said this. Records come every 30 seconds. */
const KEPT = { playing: 90, paused: 600, left: 0 } as const;
export interface Sign {
  phone: string;
  state: keyof typeof KEPT;
}
const isState = (value: unknown): value is Sign["state"] =>
  typeof value === "string" && Object.hasOwn(KEPT, value);
export const isSign = (value: unknown): value is Sign =>
  fits(value, { phone: isId, state: isState });
/** "lost": another phone plays in this one's place. It asks for a pass again and reads which phones play now. */
export type Held = "kept" | "lost";

interface Waiting extends Sign {
  account: string;
  done: (held: Held) => void;
  failed: (error: unknown) => void;
}
const queue: Waiting[] = [];
const state = { writing: false };
const TOGETHER = 100;
const MOST = 5_000;

async function write(signs: readonly Waiting[]): Promise<void> {
  try {
    const { rows } = await db().query<{ phone: string }>(
      "select app.place_signs($1::uuid[], $2::uuid[], $3::int[]) as phone",
      [signs.map((s) => s.account), signs.map((s) => s.phone), signs.map((s) => KEPT[s.state])],
    );
    const lost = new Set(rows.map((row) => row.phone));
    for (const s of signs) s.done(lost.has(s.phone) ? "lost" : "kept");
  } catch (error) {
    for (const s of signs) s.failed(error);
  }
}
/** One write at a time for all phones of this process; what comes meanwhile waits for the next one. */
async function work(): Promise<void> {
  await sleep(TOGETHER);
  await write(queue.splice(0, MOST));
  if (queue.length > 0) void work();
  else state.writing = false;
}
export function sayPlace(account: string, sign: Sign): Promise<Held> {
  return new Promise((done, failed) => {
    queue.push({ ...sign, account, done, failed });
    if (state.writing) return;
    state.writing = true;
    void work();
  });
}
