// Creators' phones on a clock that the test moves (VD-706): what rings, and in which minute.
import { randomBytes, randomUUID } from "node:crypto";
import { pushPage } from "../../apps/worker/dist/src/social/push.js";
import { TestSender } from "../../apps/worker/dist/src/testing/push-sender.js";
import { type Served, served } from "./safety-api.ts";
import { type DatabaseClock, databaseClock, inIndia } from "./safety-clock.ts";
import type { Creator } from "./safety-acts.ts";
import { owned } from "./safety-kit.ts";
import { shift } from "./safety-worker.ts";

export interface Rung extends Creator {
  /** Our id of the creator's phone. */
  phone: string;
}
const NO_SENDER = "no sender answers";
export class Phones {
  readonly #keys = randomBytes(32).toString("base64url");
  #made: { served: Served; clock: DatabaseClock } | undefined;
  /** Opens the API and the database behind it. */
  async open(tag: string): Promise<{ served: Served; clock: DatabaseClock }> {
    let clock: DatabaseClock | undefined;
    const world = await served(tag, { PUSH_TOKEN_KEYS: this.#keys }, async (db) => {
      clock = await databaseClock(db);
    });
    if (clock === undefined) throw new Error("the clock was not made");
    return (this.#made = { served: world, clock });
  }
  get #world(): { served: Served; clock: DatabaseClock } {
    if (this.#made === undefined) throw new Error("open first");
    return this.#made;
  }
  /** A creator with one phone in India, signed in for a month. */
  async creator(): Promise<Rung> {
    const { db, call } = this.#world.served;
    const made = await owned(db);
    const month = "update app.sessions set expires_at = now() + interval '30 days'";
    await db.admin(`${month} where account_id = $1`, [made.owner.id]);
    const phone = { token: `test-address-${randomUUID()}`, zone: "Asia/Kolkata" };
    const kept = await call("PUT /me/devices", phone, made.owner);
    return { ...made, phone: String(kept.body.id) };
  }
  /** Minute by minute, as the worker goes; answers the minutes in which something left. Without a sender nothing does. */
  async watch(from: string, to: string, sender: TestSender | null): Promise<Date[]> {
    const { served: world, clock } = this.#world;
    const { outbox } = shift(world.db);
    const down = (): Promise<never> => Promise.reject(new Error(NO_SENDER));
    const at: Date[] = [];
    for (let ms = inIndia(from).getTime(); ms < inIndia(to).getTime(); ms += 60_000) {
      const now = new Date(ms);
      await clock.stop(now);
      const before = sender?.sent.length ?? 0;
      await pushPage(
        {
          work: (fn) => outbox.tx("social", fn),
          send: sender?.send ?? down,
          keys: this.#keys,
        },
        now,
      ).catch((error: unknown) => {
        if (!(error instanceof Error) || !error.message.includes(NO_SENDER)) throw error;
      });
      if (sender !== null && sender.sent.length > before) at.push(now);
    }
    return at;
  }
}
/** The phones that a sender reached, each as often as it was reached. */
export const reached = (sender: TestSender): string[] => sender.sent.map((m) => m.device).sort();
